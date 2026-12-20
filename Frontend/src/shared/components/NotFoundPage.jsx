import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-ground p-6 text-center">
      <h1 className="text-2xl font-bold text-ink">Page not found</h1>
      <p className="mt-2 text-muted">The page you requested does not exist.</p>
      <Link className="mt-6 font-medium text-primary hover:underline" to="/dashboard">
        Go to dashboard
      </Link>
    </main>
  )
}
