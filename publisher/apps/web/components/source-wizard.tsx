"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";

const types = [
  { id: "WEBSITE", hint: "Public HTTP page or blog" },
  { id: "RSS", hint: "RSS or Atom feed" },
  { id: "INSTAGRAM", hint: "Photo + caption via Graph API or RSS" },
  { id: "LINKEDIN", hint: "RSS feed or official API later" },
  { id: "FACEBOOK", hint: "RSS feed or official API later" },
  { id: "OTHER", hint: "Public HTTP source" },
] as const;

type Validation = {
  ok: boolean;
  name?: string;
  type: string;
  message?: string;
  lastPublishedTitle?: string;
  imageSupport?: boolean;
  warnings?: string[];
};

export function SourceWizard({
  channelId,
  onClose,
  onCreated,
}: {
  channelId: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [step, setStep] = useState(1);
  const [type, setType] = useState<(typeof types)[number]["id"]>("WEBSITE");
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [interval, setInterval] = useState(15);
  const [validation, setValidation] = useState<Validation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function validate() {
    setPending(true);
    setError(null);
    try {
      const result = await api.post<Validation>("/api/sources/validate", { type, url, name: name || "Source" });
      setValidation(result);
      if (result.ok) {
        if (result.name && !name) setName(result.name);
        setStep(3);
      } else {
        setError(result.message ?? "Validation failed");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Validation failed");
    } finally {
      setPending(false);
    }
  }

  async function save() {
    setPending(true);
    try {
      await api.post(`/api/channels/${channelId}/sources`, {
        type,
        url,
        name: name || validation?.name || url,
        fetchIntervalMinutes: interval,
      });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save source");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <Card className="w-full max-w-xl p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-medium">Add source</h2>
          <button onClick={onClose} className="text-slate-400">
            Close
          </button>
        </div>

        {step === 1 ? (
          <div className="mt-6 grid grid-cols-2 gap-3">
            {types.map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  setType(item.id);
                  setStep(2);
                }}
                className="rounded-xl border border-white/10 px-4 py-6 text-left hover:border-accent/40 hover:bg-white/5"
              >
                <div className="font-medium">{item.id}</div>
                <div className="mt-1 text-xs text-slate-500">{item.hint}</div>
              </button>
            ))}
          </div>
        ) : null}

        {step === 2 ? (
          <div className="mt-6 space-y-4">
            <div>
              <Label>Source URL</Label>
              <Input
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder={
                  type === "INSTAGRAM" ? "https://www.instagram.com/cop17armenia/" : "https://"
                }
              />
            </div>
            <div>
              <Label>Name</Label>
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={type === "INSTAGRAM" ? "COP17 Armenia" : "OpenAI Blog"}
              />
            </div>
            <div>
              <Label>Fetch every (minutes)</Label>
              <Input type="number" value={interval} onChange={(event) => setInterval(Number(event.target.value))} />
            </div>
            {error ? <p className="text-sm text-rose-300">{error}</p> : null}
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setStep(1)}>
                Back
              </Button>
              <Button disabled={pending || !url} onClick={() => void validate()}>
                Validate source
              </Button>
            </div>
          </div>
        ) : null}

        {step === 3 && validation ? (
          <div className="mt-6 space-y-3 text-sm">
            <p className="text-emerald-300">Source detected successfully</p>
            <p>Name: {name || validation.name}</p>
            <p>Type: {validation.type}</p>
            <p>Last published content: {validation.lastPublishedTitle ?? "Unknown"}</p>
            <p>Image support: {validation.imageSupport ? "Yes" : "No"}</p>
            {validation.warnings?.map((warning) => (
              <p key={warning} className="text-amber-300">
                {warning}
              </p>
            ))}
            {error ? <p className="text-rose-300">{error}</p> : null}
            <div className="flex gap-2 pt-2">
              <Button variant="secondary" onClick={() => setStep(2)}>
                Back
              </Button>
              <Button disabled={pending} onClick={() => void save()}>
                Save source
              </Button>
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
