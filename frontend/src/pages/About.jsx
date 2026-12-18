import {
  Building2,
  ChartNoAxesCombined,
  Cloud,
  Activity,
  Database,
  Globe2,
  Image,
  MonitorPlay,
  Network,
  Server,
  ShieldCheck,
  UtensilsCrossed,
} from 'lucide-react'
import { Card } from '../components/ui'

const architectureNodes = [
  { id: 'admin', title: 'Administrator', subtitle: 'Secure workspace', icon: ShieldCheck, className: 'architecture-admin' },
  { id: 'frontend', title: 'Web frontend', subtitle: 'React · Nginx', icon: Globe2, className: 'architecture-frontend' },
  { id: 'api', title: 'Application API', subtitle: 'Express · JWT', icon: Server, className: 'architecture-api' },
  { id: 'database', title: 'PostgreSQL', subtitle: 'Restaurant data', icon: Database, className: 'architecture-database' },
  { id: 'storage', title: 'Object storage', subtitle: 'Published menu images', icon: Cloud, className: 'architecture-storage' },
  { id: 'display', title: 'Public display', subtitle: 'Live restaurant menu', icon: MonitorPlay, className: 'architecture-display' },
]

const features = [
  {
    title: 'Restaurant management',
    description: 'Create and manage restaurant profiles, contact details, and subscription status.',
    icon: Building2,
  },
  {
    title: 'Menu publishing',
    description: 'Upload, replace, schedule, and manage menu versions from one workspace.',
    icon: Image,
  },
  {
    title: 'Digital displays',
    description: 'Give each restaurant a public display for showing its current published menu.',
    icon: MonitorPlay,
  },
  {
    title: 'Workspace overview',
    description: 'Review restaurant totals, subscription status, menu activity, and recent changes.',
    icon: ChartNoAxesCombined,
  },
]

// Explain the purpose and main features of the CloudDine workspace.
export default function About() {
  return (
    <div className="mx-auto max-w-6xl">
      <header className="mb-8">
        <p className="page-eyebrow">About the platform</p>
        <h1 className="page-title">MZ CloudDine</h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">
          A centralized workspace for managing restaurant information, publishing digital menus,
          and keeping public restaurant displays up to date.
        </p>
      </header>

      <Card className="mb-6 overflow-hidden p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-700">
            <UtensilsCrossed className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">One workspace for restaurant menus</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
              CloudDine brings restaurant administration and menu publishing together. Administrators
              can manage restaurant records, publish and schedule menu updates, and open the
              restaurant&apos;s public display from the same workspace.
            </p>
          </div>
        </div>
      </Card>

      <section className="mb-8" aria-labelledby="architecture-heading">
        <div className="mb-4">
          <p className="page-eyebrow">System design</p>
          <h2 id="architecture-heading" className="mt-1 text-xl font-bold text-slate-900">How CloudDine connects</h2>
          <p className="mt-1 text-sm text-slate-500">A high-level view of application requests and menu delivery.</p>
        </div>
        <Card className="overflow-hidden p-4 sm:p-6">
          <div className="architecture-scroll" tabIndex={0} aria-label="Scrollable system architecture diagram">
            <div className="architecture-scene">
              <svg className="architecture-flows" viewBox="0 0 1000 560" role="img" aria-labelledby="architecture-svg-title architecture-svg-description">
                <title id="architecture-svg-title">MZ CloudDine system architecture and data flow</title>
                <desc id="architecture-svg-description">
                  Administrators use the React web frontend, which communicates with the Express API.
                  The API reads and writes restaurant data in PostgreSQL and stores menu images in
                  object storage. Public displays retrieve published menus through the API.
                </desc>
                <defs>
                  <linearGradient id="architecture-flow-gradient" x1="0" x2="1">
                    <stop offset="0%" stopColor="#8b5cf6" />
                    <stop offset="50%" stopColor="#38bdf8" />
                    <stop offset="100%" stopColor="#34d399" />
                  </linearGradient>
                </defs>
                <path id="flow-admin-frontend" className="architecture-flow" d="M215 170 C245 170 260 170 290 170" />
                <path id="flow-frontend-api" className="architecture-flow" d="M455 170 C485 170 500 170 530 170" />
                <path id="flow-api-database" className="architecture-flow" d="M625 205 C625 255 645 285 665 335" />
                <path id="flow-api-storage" className="architecture-flow" d="M560 205 C530 260 470 285 430 335" />
                <path id="flow-api-display" className="architecture-flow" d="M700 170 C830 170 865 250 865 335" />
                <path className="architecture-flow-return" d="M845 365 C845 285 785 225 700 205" />
                <circle className="architecture-packet">
                  <animateMotion dur="2.4s" repeatCount="indefinite" begin="0s">
                    <mpath href="#flow-admin-frontend" />
                  </animateMotion>
                </circle>
                <circle className="architecture-packet architecture-packet-delay">
                  <animateMotion dur="2.4s" repeatCount="indefinite" begin="0.5s">
                    <mpath href="#flow-frontend-api" />
                  </animateMotion>
                </circle>
                <circle className="architecture-packet architecture-packet-storage">
                  <animateMotion dur="2.8s" repeatCount="indefinite" begin="0.2s">
                    <mpath href="#flow-api-storage" />
                  </animateMotion>
                </circle>
                <circle className="architecture-packet architecture-packet-database">
                  <animateMotion dur="2.8s" repeatCount="indefinite" begin="0.9s">
                    <mpath href="#flow-api-database" />
                  </animateMotion>
                </circle>
                <circle className="architecture-packet architecture-packet-display">
                  <animateMotion dur="3.2s" repeatCount="indefinite" begin="0.4s">
                    <mpath href="#flow-api-display" />
                  </animateMotion>
                </circle>
              </svg>
              {architectureNodes.map(({ id, title, subtitle, icon: Icon, className }) => (
                <div key={id} className={`architecture-node ${className}`}>
                  <span className="architecture-node-icon"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                  <span className="architecture-node-copy">
                    <strong>{title}</strong>
                    <small>{subtitle}</small>
                  </span>
                </div>
              ))}
              <span className="architecture-path-label architecture-path-admin">Sign-in &amp; controls</span>
              <span className="architecture-path-label architecture-path-api">API requests · JWT</span>
              <span className="architecture-path-label architecture-path-display">Public menu delivery</span>
              <p className="architecture-storage-note">Menu uploads</p>
              <p className="architecture-db-note">Restaurant records · users · activity</p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500" aria-label="Diagram legend">
            <span className="inline-flex items-center gap-2"><i className="architecture-legend-dot architecture-legend-request" />Admin requests</span>
            <span className="inline-flex items-center gap-2"><i className="architecture-legend-dot architecture-legend-storage" />Menu image storage</span>
            <span className="inline-flex items-center gap-2"><i className="architecture-legend-dot architecture-legend-display" />Public menu delivery</span>
          </div>
        </Card>
        <ol className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5" aria-label="Administrator system flow">
          <li className="architecture-step"><span>1</span><p><strong>Admin signs in</strong><small>Credentials are sent from the web frontend.</small></p></li>
          <li className="architecture-step"><span>2</span><p><strong>API verifies access</strong><small>The API authenticates the admin and protects management requests.</small></p></li>
          <li className="architecture-step"><span>3</span><p><strong>Data is managed</strong><small>Restaurant and account records are read from or saved to PostgreSQL.</small></p></li>
          <li className="architecture-step"><span>4</span><p><strong>Menus are published</strong><small>Uploaded menu images are saved in object storage.</small></p></li>
          <li className="architecture-step"><span>5</span><p><strong>Displays get updates</strong><small>Public displays request the active menu through the API.</small></p></li>
        </ol>
      </section>

      <section aria-labelledby="about-features-heading">
        <div className="mb-4">
          <h2 id="about-features-heading" className="text-base font-bold text-slate-900">What you can do</h2>
          <p className="mt-1 text-sm text-slate-500">The main tools available in this workspace.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {features.map(({ title, description, icon: Icon }) => (
            <Card key={title} className="flex gap-4 p-5">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-violet-100 text-violet-700">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">{title}</h3>
                <p className="mt-1.5 text-sm leading-5 text-slate-600">{description}</p>
              </div>
            </Card>
          ))}
        </div>
      </section>

      <Card className="mt-6 flex items-start gap-3 p-5">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-violet-600" aria-hidden="true" />
        <div>
          <h2 className="text-sm font-bold text-slate-900">Administrator workspace</h2>
          <p className="mt-1 text-sm leading-5 text-slate-600">
            Workspace pages are available to signed-in administrators. Public menu displays are
            opened separately for each restaurant.
          </p>
        </div>
      </Card>

      <section className="mt-10" aria-labelledby="deployment-heading">
        <div className="mb-4">
          <p className="page-eyebrow">AWS deployment</p>
          <h2 id="deployment-heading" className="mt-1 text-xl font-bold text-slate-900">Production deployment architecture</h2>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-500">
            Admin and display browsers connect to host Nginx on EC2. The frontend and API run in
            containers; menu data is stored in RDS and images in S3, with VM and database monitoring
            reported to CloudWatch through separate paths.
          </p>
        </div>
        <Card className="overflow-hidden p-4 sm:p-6">
          <div className="deployment-scroll" tabIndex={0} aria-label="Scrollable AWS deployment architecture diagram">
            <div className="deployment-scene">
              <div className="deployment-aws-boundary">
                <span className="deployment-cloud-label"><Cloud className="h-4 w-4" aria-hidden="true" />Amazon Web Services</span>
                <span className="deployment-region-label">Application and managed cloud services</span>
              </div>
              <div className="deployment-vm-boundary">
                <span className="deployment-vm-label">Amazon EC2 · virtual machine</span>
                <span className="deployment-vm-subtitle">Docker containers · host metrics · agent</span>
              </div>
              <svg className="deployment-flows" viewBox="0 0 1400 700" role="img" aria-labelledby="deployment-svg-title deployment-svg-description">
                <title id="deployment-svg-title">Browser, AWS application, and monitoring request and response flows</title>
                <desc id="deployment-svg-description">
                  Both browsers connect to host Nginx on EC2. It forwards requests to Nginx in the
                  frontend container, which serves React and proxies /api requests to the Express
                  API container. Admin API calls carry an HttpOnly JWT cookie. The API reads and
                  writes RDS and uploads menu objects to S3. For public displays, the API returns
                  restaurant metadata and a signed S3 URL; the browser downloads menu images
                  directly from S3. Menu-update SSE events travel from the API back through both
                  Nginx proxies. The CloudWatch agent publishes VM metrics and logs, while RDS
                  publishes service metrics directly to CloudWatch.
                </desc>
                <defs>
                  <linearGradient id="deployment-flow-gradient" x1="0" x2="1">
                    <stop offset="0%" stopColor="#8b5cf6" />
                    <stop offset="50%" stopColor="#38bdf8" />
                    <stop offset="100%" stopColor="#34d399" />
                  </linearGradient>
                  <marker id="deployment-arrow-request" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                    <path d="M0 0L10 5L0 10z" fill="#8b5cf6" />
                  </marker>
                  <marker id="deployment-arrow-response" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                    <path d="M0 0L10 5L0 10z" fill="#38bdf8" />
                  </marker>
                  <marker id="deployment-arrow-storage" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                    <path d="M0 0L10 5L0 10z" fill="#34d399" />
                  </marker>
                  <marker id="deployment-arrow-monitor" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                    <path d="M0 0L10 5L0 10z" fill="#0ea5e9" />
                  </marker>
                </defs>
                <path id="deployment-admin-request" className="deployment-flow deployment-request" marker-end="url(#deployment-arrow-request)" d="M205 220 C240 220 250 325 290 325" />
                <path id="deployment-admin-response" className="deployment-flow deployment-response" marker-end="url(#deployment-arrow-response)" d="M290 355 C250 255 240 245 205 245" />
                <path id="deployment-display-request" className="deployment-flow deployment-request" marker-end="url(#deployment-arrow-request)" d="M205 500 C240 500 250 390 290 385" />
                <path id="deployment-display-response" className="deployment-flow deployment-response" marker-end="url(#deployment-arrow-response)" d="M290 410 C250 435 240 535 205 535" />
                <path id="deployment-nginx-frontend" className="deployment-flow deployment-request" marker-end="url(#deployment-arrow-request)" d="M450 310 C500 275 500 210 550 210" />
                <path id="deployment-frontend-nginx-response" className="deployment-flow deployment-response" marker-end="url(#deployment-arrow-response)" d="M550 240 C505 280 505 335 450 340" />
                <path id="deployment-nginx-api" className="deployment-flow deployment-request" marker-end="url(#deployment-arrow-request)" d="M640 257 C615 290 615 325 640 355" />
                <path id="deployment-api-nginx-response" className="deployment-flow deployment-response" marker-end="url(#deployment-arrow-response)" d="M640 355 C615 325 615 290 640 257" />
                <path id="deployment-host-sse-display" className="deployment-flow deployment-response" marker-end="url(#deployment-arrow-response)" d="M280 410 C250 430 240 530 205 545" />
                <path id="deployment-api-rds" className="deployment-flow deployment-database" marker-start="url(#deployment-arrow-response)" marker-end="url(#deployment-arrow-request)" d="M730 395 C800 355 830 225 930 225" />
                <path id="deployment-api-s3-upload" className="deployment-flow deployment-storage" marker-end="url(#deployment-arrow-storage)" d="M730 420 C810 420 840 405 930 405" />
                <path id="deployment-s3-api-response" className="deployment-flow deployment-storage deployment-response" marker-end="url(#deployment-arrow-storage)" d="M930 435 C845 455 810 450 730 445" />
                <path id="deployment-agent-cloudwatch" className="deployment-flow deployment-monitor" marker-end="url(#deployment-arrow-monitor)" d="M730 575 C805 585 850 565 930 565" />
                <path id="deployment-display-s3-request" className="deployment-flow deployment-storage" marker-end="url(#deployment-arrow-storage)" d="M205 555 C420 665 760 665 930 465" />
                <path id="deployment-display-s3-response" className="deployment-flow deployment-storage deployment-response" marker-end="url(#deployment-arrow-storage)" d="M930 490 C760 680 430 690 205 575" />
                <path id="deployment-rds-cloudwatch" className="deployment-flow deployment-monitor" marker-end="url(#deployment-arrow-monitor)" d="M1110 210 C1200 260 1200 500 1110 565" />
                <text className="deployment-flow-label" x="215" y="290">HTTPS request</text>
                <text className="deployment-flow-label deployment-label-response" x="212" y="235">HTML response</text>
                <text className="deployment-flow-label" x="215" y="465">Display request</text>
                <text className="deployment-flow-label deployment-label-response" x="212" y="550">Menu page response</text>
                <text className="deployment-flow-label" x="465" y="365">Host proxy</text>
                <text className="deployment-flow-label" x="615" y="320">/api · JWT cookie</text>
                <text className="deployment-flow-label deployment-label-response" x="685" y="320">JSON · signed URL · SSE</text>
                <text className="deployment-flow-label deployment-label-response" x="275" y="460">SSE to display</text>
                <text className="deployment-flow-label" x="810" y="290">SQL · TLS</text>
                <text className="deployment-flow-label" x="805" y="390">Upload menu</text>
                <text className="deployment-flow-label deployment-label-response" x="800" y="465">Upload acknowledgement</text>
                <text className="deployment-flow-label" x="772" y="600">EC2 CPU · RAM · disk · logs</text>
                <text className="deployment-flow-label" x="1170" y="390">RDS metrics</text>
                <text className="deployment-flow-label" x="430" y="655">Signed image request · image response</text>
                <circle className="deployment-packet deployment-packet-request">
                  <animateMotion dur="2.6s" repeatCount="indefinite">
                    <mpath href="#deployment-admin-request" />
                  </animateMotion>
                </circle>
                <circle className="deployment-packet deployment-packet-response">
                  <animateMotion dur="2.6s" repeatCount="indefinite" begin="1.1s">
                    <mpath href="#deployment-admin-response" />
                  </animateMotion>
                </circle>
                <circle className="deployment-packet deployment-packet-request">
                  <animateMotion dur="3s" repeatCount="indefinite" begin="0.6s">
                    <mpath href="#deployment-display-request" />
                  </animateMotion>
                </circle>
                <circle className="deployment-packet deployment-packet-response">
                  <animateMotion dur="3s" repeatCount="indefinite" begin="1.8s">
                    <mpath href="#deployment-display-response" />
                  </animateMotion>
                </circle>
                <circle className="deployment-packet deployment-packet-request">
                  <animateMotion dur="2.8s" repeatCount="indefinite" begin="0.2s">
                    <mpath href="#deployment-nginx-api" />
                  </animateMotion>
                </circle>
                <circle className="deployment-packet deployment-packet-response">
                  <animateMotion dur="2.8s" repeatCount="indefinite" begin="1.1s">
                    <mpath href="#deployment-api-nginx-response" />
                  </animateMotion>
                </circle>
                <circle className="deployment-packet deployment-packet-response">
                  <animateMotion dur="2.8s" repeatCount="indefinite" begin="1.5s">
                    <mpath href="#deployment-frontend-nginx-response" />
                  </animateMotion>
                </circle>
                <circle className="deployment-packet deployment-packet-response">
                  <animateMotion dur="2.8s" repeatCount="indefinite" begin="1.9s">
                    <mpath href="#deployment-host-sse-display" />
                  </animateMotion>
                </circle>
                <circle className="deployment-packet deployment-packet-database">
                  <animateMotion dur="2.8s" repeatCount="indefinite" begin="0.5s">
                    <mpath href="#deployment-api-rds" />
                  </animateMotion>
                </circle>
                <circle className="deployment-packet deployment-packet-storage">
                  <animateMotion dur="2.8s" repeatCount="indefinite" begin="0.9s">
                    <mpath href="#deployment-api-s3-upload" />
                  </animateMotion>
                </circle>
                <circle className="deployment-packet deployment-packet-monitor">
                  <animateMotion dur="3s" repeatCount="indefinite" begin="0.4s">
                    <mpath href="#deployment-agent-cloudwatch" />
                  </animateMotion>
                </circle>
                <circle className="deployment-packet deployment-packet-storage">
                  <animateMotion dur="3.2s" repeatCount="indefinite" begin="0.6s">
                    <mpath href="#deployment-display-s3-request" />
                  </animateMotion>
                </circle>
                <circle className="deployment-packet deployment-packet-storage">
                  <animateMotion dur="3.2s" repeatCount="indefinite" begin="1.8s">
                    <mpath href="#deployment-display-s3-response" />
                  </animateMotion>
                </circle>
                <circle className="deployment-packet deployment-packet-monitor">
                  <animateMotion dur="3.2s" repeatCount="indefinite" begin="0.8s">
                    <mpath href="#deployment-rds-cloudwatch" />
                  </animateMotion>
                </circle>
              </svg>
              <div className="deployment-node deployment-browser deployment-admin-browser">
                <span className="deployment-node-icon"><Globe2 className="h-5 w-5" aria-hidden="true" /></span>
                <span><strong>Admin web browser</strong><small>Sign-in · manage restaurants</small></span>
              </div>
              <div className="deployment-node deployment-browser deployment-display-browser">
                <span className="deployment-node-icon"><MonitorPlay className="h-5 w-5" aria-hidden="true" /></span>
                <span><strong>Menu display browser</strong><small>Public restaurant screen</small></span>
              </div>
              <div className="deployment-node deployment-nginx">
                <span className="deployment-node-icon"><Network className="h-5 w-5" aria-hidden="true" /></span>
                <span><strong>Host Nginx</strong><small>TLS · reverse proxy · SSE</small></span>
              </div>
              <div className="deployment-node deployment-frontend">
                <span className="deployment-node-icon"><MonitorPlay className="h-5 w-5" aria-hidden="true" /></span>
                <span><strong>Frontend container</strong><small>Nginx · React · Docker health</small></span>
              </div>
              <div className="deployment-node deployment-api">
                <span className="deployment-node-icon"><Server className="h-5 w-5" aria-hidden="true" /></span>
                <span><strong>API container</strong><small>Express · /health · DB + S3</small></span>
              </div>
              <div className="deployment-node deployment-agent">
                <span className="deployment-node-icon"><Activity className="h-5 w-5" aria-hidden="true" /></span>
                <span><strong>CloudWatch agent</strong><small>CPU · RAM · disk · Docker logs</small></span>
              </div>
              <div className="deployment-node deployment-rds">
                <span className="deployment-node-icon"><Database className="h-5 w-5" aria-hidden="true" /></span>
                <span><strong>Amazon RDS</strong><small>PostgreSQL · connections · storage</small></span>
              </div>
              <div className="deployment-node deployment-s3">
                <span className="deployment-node-icon"><Cloud className="h-5 w-5" aria-hidden="true" /></span>
                <span><strong>Amazon S3</strong><small>Menu image objects</small></span>
              </div>
              <div className="deployment-node deployment-cloudwatch">
                <span className="deployment-node-icon"><ChartNoAxesCombined className="h-5 w-5" aria-hidden="true" /></span>
                <span><strong>Amazon CloudWatch</strong><small>EC2 CPU · RAM · disk</small><small>RDS metrics · VM logs</small></span>
              </div>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500" aria-label="Deployment diagram legend">
            <span className="inline-flex items-center gap-2"><i className="deployment-legend-dot deployment-legend-request" />Request to AWS</span>
            <span className="inline-flex items-center gap-2"><i className="deployment-legend-dot deployment-legend-response" />Response to browser</span>
            <span className="inline-flex items-center gap-2"><i className="deployment-legend-dot deployment-legend-storage" />Menu image storage</span>
            <span className="inline-flex items-center gap-2"><i className="deployment-legend-dot deployment-legend-monitor" />VM and database monitoring</span>
          </div>
        </Card>
        <p className="mt-3 text-xs leading-5 text-slate-500">
          CloudWatch receives EC2 status and CPU, memory, and root-disk metrics, plus Docker, Nginx,
          and system logs from the VM agent. Docker health checks report frontend/API container
          readiness to Docker; the agent forwards container logs, not container-health metrics.
          RDS publishes database metrics separately, while API <code>/health</code> checks database
          and S3 availability. Configure a probe or metric/alarm to surface application health in CloudWatch.
        </p>
      </section>
    </div>
  )
}
