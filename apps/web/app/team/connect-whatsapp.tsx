"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { primaryButtonClass } from "@/components/ui";
import { connectWhatsapp } from "./actions";

type SignupMessage = {
  type?: string;
  event?: string;
  data?: { phone_number_id?: string; waba_id?: string; error_message?: string };
};

type FbLoginResponse = { authResponse?: { code?: string } | null };

type Facebook = {
  init: (options: { appId: string; cookie: boolean; xfbml: boolean; version: string }) => void;
  login: (callback: (response: FbLoginResponse) => void, options: Record<string, unknown>) => void;
};

declare global {
  interface Window {
    FB?: Facebook;
    fbAsyncInit?: () => void;
  }
}

export function ConnectWhatsapp({
  appId,
  configId,
  configured,
  note,
}: {
  appId: string;
  configId: string;
  configured: boolean;
  note?: string;
}) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const ids = useRef<{ phoneNumberId?: string; wabaId?: string }>({});

  useEffect(() => {
    if (!configured) return;

    function onMessage(event: MessageEvent) {
      if (event.origin !== "https://www.facebook.com" && event.origin !== "https://web.facebook.com") return;
      const data = parseSignup(event.data);
      if (!data || data.type !== "WA_EMBEDDED_SIGNUP") return;
      if (data.event === "FINISH") {
        ids.current = {
          phoneNumberId: data.data?.phone_number_id,
          wabaId: data.data?.waba_id,
        };
        setError(null);
      } else if (data.event === "CANCEL") {
        setError("Connect was cancelled.");
      } else if (data.event === "ERROR") {
        setError(data.data?.error_message?.slice(0, 200) || "WhatsApp could not finish connecting.");
      }
    }

    window.addEventListener("message", onMessage);
    window.fbAsyncInit = () => {
      window.FB?.init({ appId, cookie: true, xfbml: false, version: "v21.0" });
      setReady(true);
    };
    if (window.FB) window.fbAsyncInit();
    else if (!document.getElementById("facebook-jssdk")) {
      const script = document.createElement("script");
      script.id = "facebook-jssdk";
      script.async = true;
      script.src = "https://connect.facebook.net/en_US/sdk.js";
      document.body.appendChild(script);
    }

    return () => window.removeEventListener("message", onMessage);
  }, [appId, configured]);

  function connect() {
    setError(null);
    setWarning(null);
    const fb = window.FB;
    if (!fb) {
      setError("WhatsApp's connect window is still loading.");
      return;
    }
    ids.current = {};
    fb.login(
      (response) => {
        const code = response.authResponse?.code;
        if (!code) {
          setError("Connect was cancelled.");
          return;
        }
        waitForIds(0, code);
      },
      {
        config_id: configId,
        response_type: "code",
        override_default_response_type: true,
        extras: { setup: {}, sessionInfoVersion: "3" },
      },
    );
  }

  function waitForIds(attempt: number, code: string) {
    const phoneNumberId = ids.current.phoneNumberId;
    const wabaId = ids.current.wabaId;
    if (phoneNumberId && wabaId) {
      startTransition(async () => {
        const result = await connectWhatsapp({ code, phoneNumberId, wabaId });
        if (result.error) {
          setError(result.error);
          return;
        }
        setWarning(result.warning ?? null);
        router.refresh();
      });
      return;
    }
    if (attempt >= 10) {
      setError("WhatsApp did not return the phone number. Try connecting again.");
      return;
    }
    window.setTimeout(() => waitForIds(attempt + 1, code), 200);
  }

  if (!configured) {
    return (
      <p className="text-xs leading-5 text-zinc-500">
        {note ||
          "Connecting a number from here needs WHATSAPP_APP_ID and WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID on the API. A number can still be linked in the database until then."}
      </p>
    );
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button type="button" onClick={connect} disabled={!ready || pending} className={primaryButtonClass}>
        {pending ? "Connecting…" : "Connect WhatsApp number"}
      </button>
      {error && (
        <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      {warning && <p className="text-xs font-medium text-amber-700 dark:text-amber-300">{warning}</p>}
    </div>
  );
}

function parseSignup(data: unknown): SignupMessage | null {
  if (typeof data === "string") {
    try {
      return JSON.parse(data) as SignupMessage;
    } catch {
      return null;
    }
  }
  if (data && typeof data === "object") return data as SignupMessage;
  return null;
}
