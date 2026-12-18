# AWS S3 Private Menu Storage

## 1. Create a private bucket

```bash
export AWS_REGION=us-east-1
export AWS_S3_BUCKET=menu-cloud-private-prod

if [[ "$AWS_REGION" == "us-east-1" ]]; then
  aws s3api create-bucket --bucket "$AWS_S3_BUCKET" --region us-east-1
else
  aws s3api create-bucket --bucket "$AWS_S3_BUCKET" --region "$AWS_REGION" \
    --create-bucket-configuration LocationConstraint="$AWS_REGION"
fi

aws s3api put-public-access-block --bucket "$AWS_S3_BUCKET" \
  --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true

aws s3api put-bucket-ownership-controls --bucket "$AWS_S3_BUCKET" \
  --ownership-controls 'Rules=[{ObjectOwnership=BucketOwnerEnforced}]'

aws s3api put-bucket-encryption --bucket "$AWS_S3_BUCKET" \
  --server-side-encryption-configuration \
  '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'
```

## 2. Create the minimal IAM policy

```bash
export AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)

cat >/tmp/menu-cloud-s3-policy.json <<'JSON'
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "MenuObjectAccess",
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"],
      "Resource": "arn:aws:s3:::menu-cloud-private-prod/restaurants/*"
    },
    {
      "Sid": "MenuBucketList",
      "Effect": "Allow",
      "Action": ["s3:ListBucket"],
      "Resource": "arn:aws:s3:::menu-cloud-private-prod"
    }
  ]
}
JSON

aws iam create-policy \
  --policy-name MenuCloudS3Access \
  --policy-document file:///tmp/menu-cloud-s3-policy.json
```

Replace `menu-cloud-private-prod` in the policy if a different bucket name is used.

## 3. Attach the policy to the EC2 instance role

```bash
export INSTANCE_ROLE_NAME=MenuCloudEC2Role
export INSTANCE_PROFILE_NAME=MenuCloudEC2Profile

cat >/tmp/menu-cloud-trust-policy.json <<'JSON'
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": {"Service": "ec2.amazonaws.com"},
    "Action": "sts:AssumeRole"
  }]
}
JSON

aws iam create-role \
  --role-name "$INSTANCE_ROLE_NAME" \
  --assume-role-policy-document file:///tmp/menu-cloud-trust-policy.json

aws iam attach-role-policy \
  --role-name "$INSTANCE_ROLE_NAME" \
  --policy-arn "arn:aws:iam::$AWS_ACCOUNT_ID:policy/MenuCloudS3Access"

aws iam create-instance-profile --instance-profile-name "$INSTANCE_PROFILE_NAME"
aws iam add-role-to-instance-profile \
  --instance-profile-name "$INSTANCE_PROFILE_NAME" \
  --role-name "$INSTANCE_ROLE_NAME"

# Attach to a running instance, then verify/restart metadata credentials as needed.
aws ec2 associate-iam-instance-profile \
  --instance-id i-REPLACE_WITH_INSTANCE_ID \
  --iam-instance-profile Name="$INSTANCE_PROFILE_NAME"

aws ec2 describe-iam-instance-profile-associations \
  --filters Name=instance-id,Values=i-REPLACE_WITH_INSTANCE_ID
```

Restart the application container or VM after attaching the instance profile.

## 4. Configure the backend

Set these values in the production environment:

```dotenv
STORAGE_PROVIDER=s3
AWS_REGION=us-east-1
AWS_S3_BUCKET=menu-cloud-private-prod
MENU_SIGNED_URL_TTL_SECONDS=900
```

Leave `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and `AWS_SESSION_TOKEN` empty when using an EC2 instance role.

For local credential testing only, set the three AWS credential variables in the local environment or secret manager.

## 5. Verify app uploads

1. Log in and create or open `REST001`.
2. Upload one JPG, PNG, or WebP menu.
3. List objects:

```bash
aws s3api list-objects-v2 \
  --bucket "$AWS_S3_BUCKET" \
  --prefix 'restaurants/REST001/menus/'
```

4. Inspect the exact object key returned by the upload API:

```bash
aws s3api head-object \
  --bucket "$AWS_S3_BUCKET" \
  --key 'restaurants/REST001/menus/<timestamp>-<uuid>.<ext>'
```

5. Open the public display and verify the signed URL resolves. The URL should expire after the configured TTL and the bucket should remain inaccessible through public URLs.

## Troubleshooting

- `AccessDenied` on PutObject: verify the instance role policy ARN and bucket name.
- `InvalidAccessKeyId` or `NoCredentials`: verify instance-role association or local AWS credentials.
- Signed URL returns `AccessDenied`: verify `GetObject` permission and system time/NTP.
- Public browser access should remain disabled; use the short-lived signed URL.
