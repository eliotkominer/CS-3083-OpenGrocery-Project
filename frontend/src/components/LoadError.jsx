// Explains why a page's data could not be loaded. `messages` maps HTTP
// status codes to page-specific text; anything else shows `fallback`.
export default function LoadError({ error, messages = {}, fallback }) {
  return (
    <p role="alert" className="load-error">
      {messages[error?.status] ?? fallback}
    </p>
  );
}
