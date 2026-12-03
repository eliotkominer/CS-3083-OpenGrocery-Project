import "./Notice.css";

// A success or error message for the result of an action.
// notice: { kind: "success" | "error", text: string } or null.
export default function Notice({ notice }) {
  return (
    <div role="status" aria-live="polite">
      {notice && <p className={`notice notice-${notice.kind}`}>{notice.text}</p>}
    </div>
  );
}
