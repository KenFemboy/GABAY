import { Link } from 'react-router-dom'

export default function UnauthorizedPage() {
  return (
    <section className="mx-auto max-w-lg rounded-xl bg-white p-8 text-center shadow">
      <h1 className="text-2xl font-bold text-ink">Access restricted</h1>
      <p className="mt-2 text-muted">
        Your role does not have access to this page. Contact your System Administrator if you
        believe this is a mistake.
      </p>
      <Link className="mt-6 inline-block font-medium text-primary hover:underline" to="/dashboard">
        Back to dashboard
      </Link>
    </section>
  )
}
