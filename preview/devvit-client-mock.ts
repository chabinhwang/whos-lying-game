/**
 * Local stand-in for `@devvit/web/client`, used only by `npm run preview`.
 * Effects are forwarded to the preview shell (the parent window), which
 * plays the part of the Reddit app around the web view.
 */
const params = new URLSearchParams(location.search);

const cookie = (name: string): string | undefined =>
  document.cookie
    .split('; ')
    .find((c) => c.startsWith(`${name}=`))
    ?.slice(name.length + 1);

const user = cookie('wl_user');
const theme = params.get('theme');
if (theme === 'dark' || theme === 'light') document.documentElement.dataset.theme = theme;

const standalone = window.parent === window;

/** Without the preview shell around the page, effects are shown in the page itself. */
const handleLocally = (message: Record<string, unknown>) => {
  const box = document.createElement('div');
  box.dataset.mockEffect = String(message.type);
  box.style.cssText =
    'position:fixed;left:12px;right:12px;bottom:90px;z-index:99;padding:14px;border-radius:12px;' +
    'background:#1f2328;color:#fff;font:14px/1.4 system-ui;white-space:pre-wrap;box-shadow:0 6px 24px #0005';
  if (message.type === 'toast') {
    const toast = message.toast as { text: string };
    box.textContent = toast.text;
    document.body.append(box);
    setTimeout(() => box.remove(), 2600);
  } else if (message.type === 'share') {
    box.textContent = `[share sheet] ${String(message.title ?? '')}\n${String(message.text ?? '')}\ndata: ${String(message.data ?? '')}`;
    box.onclick = () => box.remove();
    document.body.append(box);
  } else if (message.type === 'login') {
    // Simulates Reddit's login flow, which reloads the page afterwards.
    document.cookie = 'wl_user=alice; path=/';
    location.reload();
  }
};

const toShell = (message: Record<string, unknown>) =>
  standalone ? handleLocally(message) : window.parent.postMessage(message, '*');

export const context = {
  postId: cookie('wl_post') ?? 't3_demo',
  userId: user ? `t2_${user}` : undefined,
  username: user,
  subredditName: 'preview',
  postData: (() => {
    try {
      return JSON.parse(params.get('pd') ?? '{}');
    } catch {
      return {};
    }
  })(),
};

export const requestExpandedMode = (event: MouseEvent, entry: string, options?: { title?: string }) => {
  if (!event.isTrusted) console.warn('requestExpandedMode needs a trusted user event');
  toShell({ type: 'expand', entry, title: options?.title });
};

export const exitExpandedMode = () => toShell({ type: 'collapse' });

export const getWebViewMode = () => (params.get('mode') === 'expanded' ? 'expanded' : 'inline');

export const showToast = (toast: string | { text: string; appearance?: string }) =>
  toShell({ type: 'toast', toast: typeof toast === 'string' ? { text: toast } : toast });

export const showShareSheet = async (opts: { title?: string; text?: string; data?: string }) => {
  toShell({ type: 'share', ...opts });
};

export const getShareData = (): string | undefined => params.get('share') ?? undefined;

export const showLoginPrompt = () => toShell({ type: 'login' });

export const navigateTo = (url: string) => window.open(url, '_blank');
