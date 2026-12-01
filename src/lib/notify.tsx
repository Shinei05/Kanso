import { toast, type TypeOptions } from "react-toastify";

interface ToastPayloadProps {
  title: string;
  description: string;
}

function ToastContent({ title, description }: ToastPayloadProps) {
  return (
    <div className="flex flex-col gap-0.5 pr-2 font-sans">
      <div className="text-sm font-semibold leading-tight text-white">
        {title}
      </div>
      <div className="text-xs font-normal leading-snug text-white/95">
        {description}
      </div>
    </div>
  );
}

const lastFiredByKey = new Map<string, number>();
const COOLDOWN_MS = 1200;

function showDeduplicatedToast(
  type: TypeOptions,
  title: string,
  description: string
) {
  const toastId = `${type}:${title}`;
  const exactKey = `${type}:${title}:${description}`;
  const now = Date.now();
  const lastFired = lastFiredByKey.get(exactKey) ?? 0;

  // Cooldown guard: ignore rapid identical triggers within 1.2s
  if (now - lastFired < COOLDOWN_MS && toast.isActive(toastId)) {
    return;
  }
  lastFiredByKey.set(exactKey, now);

  const content = <ToastContent title={title} description={description} />;

  // If a toast with the same title/type is already visible, update it in place instead of stacking
  if (toast.isActive(toastId)) {
    toast.update(toastId, {
      render: content,
      type,
      autoClose: 3500,
    });
    return;
  }

  toast(content, {
    toastId,
    type,
    autoClose: 3500,
  });
}

export const notify = {
  success(title: string, description: string) {
    showDeduplicatedToast("success", title, description);
  },
  error(title: string, description: string) {
    showDeduplicatedToast("error", title, description);
  },
  warning(title: string, description: string) {
    showDeduplicatedToast("warning", title, description);
  },
  info(title: string, description: string) {
    showDeduplicatedToast("info", title, description);
  },
};
