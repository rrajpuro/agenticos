import { createSignal } from "solid-js";
import { builtInBranding, readBranding } from "./branding";

const [branding, setBranding] = createSignal(builtInBranding);
export { branding };

export async function loadPlatformBranding() {
  const value = await readBranding();
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (icon) icon.href = value.faviconUrl;
  if (document.title === builtInBranding.appName)
    document.title = value.appName;
  setBranding(value);
}

export function PlatformWordmark(props: { class?: string }) {
  return (
    <div
      data-component="platform-wordmark"
      class={`flex min-w-0 max-w-full items-center justify-center gap-[0.35em] font-semibold leading-tight tracking-[-0.04em] ${props.class ?? ""}`}
    >
      <img
        src={branding().logoUrl}
        alt=""
        class="size-[1.12em] shrink-0 rounded-[0.18em] object-contain"
      />
      <span
        dir="auto"
        class="line-clamp-2 min-w-0 break-words"
        title={branding().appName}
      >
        {branding().appName}
      </span>
    </div>
  );
}
