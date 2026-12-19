export interface GmailStatusResponse {
  ok: boolean;
  configured: boolean;
  sandboxAvailable: boolean;
  connected: boolean;
  maskedEmail: string | null;
  scope: string;
  allowedSenderDomains: string[];
  redirectUri: string;
  mode: 'live_oauth' | 'sandbox_ready';
}

export interface GmailPopupResult {
  connected: boolean;
  maskedEmail: string;
}

export class GmailOAuthClientError extends Error {
  code: 'not_configured' | 'popup_blocked' | 'cancelled' | 'oauth_error';
  constructor(
    message: string,
    code: 'not_configured' | 'popup_blocked' | 'cancelled' | 'oauth_error'
  ) {
    super(message);
    this.code = code;
  }
}

export function isTrustedOAuthOrigin(origin: string): boolean {
  return typeof window !== 'undefined' && origin === window.location.origin;
}

export async function getGmailStatus(): Promise<GmailStatusResponse | null> {
  try {
    const res = await fetch('api/gmail/status', {
      method: 'GET',
      credentials: 'include',
    });
    if (!res.ok) return null;
    return (await res.json()) as GmailStatusResponse;
  } catch {
    return null;
  }
}

/**
 * Starts the server-backed Google Cloud OAuth 2.0 popup flow directly from a user click.
 * Access tokens remain strictly server-side in an HttpOnly session cookie — never stored
 * in localStorage, sessionStorage, or postMessage payloads.
 */
export async function connectGmailViaOAuthPopup(): Promise<GmailPopupResult> {
  const res = await fetch('api/gmail/auth-url', {
    method: 'GET',
    credentials: 'include',
  });
  const data = (await res.json().catch(() => null)) as {
    ok?: boolean;
    url?: string;
    configured?: boolean;
    error?: string;
  } | null;

  if (!res.ok || !data?.url) {
    if (res.status === 503 || data?.configured === false) {
      throw new GmailOAuthClientError(
        data?.error ||
          'Google OAuth credentials are not configured yet. Use Sandbox Preview below to test right away.',
        'not_configured'
      );
    }
    throw new GmailOAuthClientError(
      data?.error || 'Could not start Google sign-in. Please try again.',
      'oauth_error'
    );
  }

  const popup = window.open(data.url, 'paisapilot_gmail_oauth', 'width=560,height=680');
  if (!popup) {
    throw new GmailOAuthClientError(
      'Pop-ups were blocked by your browser. Please allow pop-ups and try again.',
      'popup_blocked'
    );
  }

  return new Promise<GmailPopupResult>((resolve, reject) => {
    let settled = false;
    let pollTimer: number | null = null;

    const cleanup = () => {
      window.removeEventListener('message', handleMessage);
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    const finishSuccess = (maskedEmail: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({ connected: true, maskedEmail: maskedEmail || 'Gmail' });
    };

    const finishError = (err: GmailOAuthClientError) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (event.source !== popup) return;
      const payload = event.data as
        | { type?: string; maskedEmail?: string; error?: string }
        | null;
      if (!payload || typeof payload !== 'object') return;

      if (payload.type === 'OAUTH_AUTH_SUCCESS') {
        finishSuccess(typeof payload.maskedEmail === 'string' ? payload.maskedEmail : 'Gmail');
      } else if (payload.type === 'OAUTH_AUTH_ERROR') {
        finishError(
          new GmailOAuthClientError(
            typeof payload.error === 'string' && payload.error.trim()
              ? payload.error
              : 'Google sign-in could not be completed. Please try again.',
            'oauth_error'
          )
        );
      }
    };

    window.addEventListener('message', handleMessage);

    // Fallback poll in case user manually closes the popup or COOP severs window.opener
    pollTimer = window.setInterval(async () => {
      if (!popup.closed) return;
      if (settled) return;
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
      const status = await getGmailStatus();
      if (status?.connected) {
        finishSuccess(status.maskedEmail ?? 'Gmail');
      } else {
        finishError(
          new GmailOAuthClientError(
            'Gmail sign-in window was closed before completing. Please try again.',
            'cancelled'
          )
        );
      }
    }, 500);
  });
}

export async function disconnectGmailSession(): Promise<void> {
  try {
    await fetch('api/gmail/disconnect', {
      method: 'POST',
      credentials: 'include',
    });
  } catch {
    // Ignore transient network errors on disconnect
  }
}
