import type { Toast } from "../types";

export function ToastContainer({ toasts }: { toasts: Toast[] }): JSX.Element {
  return (
    <div className="toasts" role="status">
      {toasts.map((toast) => <p key={toast.id} className="toast">{toast.message}</p>)}
    </div>
  );
}
