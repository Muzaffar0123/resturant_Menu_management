export function createS3StorageAdapter(env = process.env) {
  const bucket = env.AWS_S3_BUCKET?.trim()
  const region = env.AWS_REGION?.trim()
  if (!bucket || !region) {
    throw new Error('AWS_REGION and AWS_S3_BUCKET are required when STORAGE_PROVIDER=s3.')
  }

  let s3ModulePromise
  let presignerModulePromise
  const endpoint = env.S3_ENDPOINT?.trim() || undefined
  const publicEndpoint = env.S3_PUBLIC_ENDPOINT?.trim() || endpoint

  async function getS3Module() {
    s3ModulePromise ||= import('@aws-sdk/client-s3')
    return s3ModulePromise
  }

  async function getPresignerModule() {
    presignerModulePromise ||= import('@aws-sdk/s3-request-presigner')
    return presignerModulePromise
  }

  function createClient(clientEndpoint = endpoint) {
    // AWS SDK v3 automatically uses the environment credential chain,
    // then IAM instance profile / ECS / workload identity credentials.
    return getS3Module().then(({ S3Client }) => new S3Client({
      region,
      ...(clientEndpoint ? { endpoint: clientEndpoint, forcePathStyle: true } : {}),
    }))
  }

  async function upload(key, buffer, contentType) {
    if (!key || !Buffer.isBuffer(buffer) || !contentType) {
      throw new Error('S3 upload requires an object key, Buffer, and content type.')
    }
    const { PutObjectCommand } = await getS3Module()
    const client = await createClient()
    await client.send(new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: buffer,
      ContentType: contentType,
      ServerSideEncryption: 'AES256',
      CacheControl: 'private, max-age=60',
    }))
  }

  async function deleteObject(key) {
    if (!key) throw new Error('S3 delete requires an object key.')
    const { DeleteObjectCommand } = await getS3Module()
    const client = await createClient()
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }))
  }

  async function getReadUrl(key, downloadName) {
    if (!key) throw new Error('S3 read URL requires an object key.')
    const ttl = Number.parseInt(env.MENU_SIGNED_URL_TTL_SECONDS || '900', 10)
    const expiresIn = Number.isSafeInteger(ttl) && ttl >= 60 && ttl <= 3600
      ? ttl
      : 900
    const { GetObjectCommand } = await getS3Module()
    const { getSignedUrl } = await getPresignerModule()
    const client = await createClient(publicEndpoint)
    const safeDownloadName = downloadName?.replace(/[^a-zA-Z0-9._-]/g, '_')
    return getSignedUrl(client, new GetObjectCommand({
      Bucket: bucket,
      Key: key,
      ...(safeDownloadName ? { ResponseContentDisposition: `attachment; filename="${safeDownloadName}"` } : {}),
    }), { expiresIn })
  }

  async function checkHealth() {
    const { HeadBucketCommand } = await getS3Module()
    const client = await createClient()
    await client.send(new HeadBucketCommand({ Bucket: bucket }))
    return true
  }

  return { upload, delete: deleteObject, getReadUrl, checkHealth }
}

export function createAzureStorageAdapter() {
  // TODO: Implement Azure Blob upload, delete, and SAS read URLs.
  throw new Error('Storage provider "azure" is not implemented yet.')
}

export function createGcsStorageAdapter() {
  // TODO: Implement Google Cloud Storage upload, delete, and signed read URLs.
  throw new Error('Storage provider "gcs" is not implemented yet.')
}
