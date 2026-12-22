import { Link } from 'react-router-dom';
import { PagePlaceholder } from './PagePlaceholder';

export function NotFoundPage() {
  return (
    <>
      <PagePlaceholder
        title="Page not found"
        description="This address does not match any dashboard page."
      />
      <Link to="/" className="mt-4 inline-block text-indigo-700 underline">
        Back to Overview
      </Link>
    </>
  );
}
