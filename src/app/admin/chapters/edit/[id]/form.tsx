"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Workspace } from "@/lib/db/revisions";
import { revisionAction } from "./actions";
import { translateDraft, saveGlossary, removeGlossary } from "@/lib/actions/translation";

type Entry = Workspace["history"][number];
const labels = {
  DRAFT: "Draft", IN_REVIEW: "In review", APPROVED: "Approved",
  CHANGES_REQUESTED: "Changes requested", IMPORTED: "Original publication",
};

function Fields({ data, row }: { data: Workspace; row: Entry }) {
  return <>
    <input type="hidden" name="novelId" value={data.novelId} />
    <input type="hidden" name="chapterId" value={data.id} />
    <input type="hidden" name="revisionId" value={row.id} />
    <input type="hidden" name="version" value={row.version} />
  </>;
}

function Editor({ data, row, history, pending }: { data: Workspace; row: Entry; history: Entry[]; pending: boolean }) {
  const [title, setTitle] = useState(row.title);
  const [source, setSource] = useState(row.sourceRef ?? "");
  const [sourceText, setSourceText] = useState(row.sourceText);
  const [text, setText] = useState(row.markdown);
  const sourceRefState = useRef(sourceText);
  const translationRefState = useRef(text);
  const [providerId, setProviderId] = useState(String(data.providers[0]?.id ?? ""));
  const [sourceLanguage, setSourceLanguage] = useState("Japanese");
  const [targetLanguage, setTargetLanguage] = useState("English");
  const [mobilePane, setMobilePane] = useState<"source" | "translation">("source");
  const [aiPending, setAiPending] = useState(false);
  const [aiMessage, setAiMessage] = useState("");
  const [compareId, setCompareId] = useState("");
  const newDraft = row.state !== "DRAFT";
  const prior = history.find(entry => String(entry.id) === compareId);
  const flags: string[] = [];
  const sourceParagraphs = sourceText.split(/\n\s*\n/).filter(value => value.trim()).length;
  const translationParagraphs = text.split(/\n\s*\n/).filter(value => value.trim()).length;
  if (sourceParagraphs > 1 && translationParagraphs < sourceParagraphs)
    flags.push("Possible missing paragraphs");
  if (/[\u3040-\u30ff\u3400-\u9fff]{8,}/.test(text))
    flags.push("Possible untranslated Japanese or Chinese text");
  for (const term of data.glossary) {
    if (sourceText.toLocaleLowerCase().includes(term.sourceTerm.toLocaleLowerCase()) &&
        !text.toLocaleLowerCase().includes(term.preferredTranslation.toLocaleLowerCase()))
      flags.push("Check preferred term: " + term.sourceTerm);
  }
  async function requestTranslation() {
    const requestedSource = sourceText;
    const requestedText = text;
    const form = new FormData();
    form.set("novelId", String(data.novelId));
    form.set("providerId", providerId);
    form.set("source", requestedSource);
    form.set("sourceLanguage", sourceLanguage);
    form.set("targetLanguage", targetLanguage);
    setAiPending(true);
    setAiMessage("Sending source text to " + (data.providers.find(item => String(item.id) === providerId)?.name ?? "the selected provider") + "…");
    try {
      const result = await translateDraft(form);
      if ("error" in result && result.error) setAiMessage(result.error);
      else if (!("translatedText" in result)) setAiMessage("Translation failed. The draft is unchanged.");
      else if (sourceRefState.current !== requestedSource || translationRefState.current !== requestedText)
        setAiMessage("The draft changed while the provider was working. Its result was not applied.");
      else {
        translationRefState.current = result.translatedText;
        setText(result.translatedText);
        setAiMessage("Translation returned. Review and save it as a draft.");
      }
    } finally { setAiPending(false); }
  }
  return <div className="space-y-4">
    <h2 className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">{newDraft ? `Start revision ${row.number + 1}` : `Edit revision ${row.number}`}</h2>
    {newDraft && <p className="text-sm">Saving creates a new draft. The selected and live versions stay in place.</p>}
    <label className="block font-semibold">Chapter title
      <Input name="title" className="mt-1" required maxLength={500} readOnly={pending}
        value={title} onChange={e => setTitle(e.target.value)} />
    </label>
    <label className="block font-semibold">Source reference · private
      <Input name="sourceRef" className="mt-1" maxLength={2000} readOnly={pending} placeholder="Source chapter URL or reference"
        value={source} onChange={e => setSource(e.target.value)} />
    </label>
    <div className="flex gap-2 lg:hidden">
      <Button type="button" variant={mobilePane === "source" ? "default" : "outline"} onClick={() => setMobilePane("source")}>Source</Button>
      <Button type="button" variant={mobilePane === "translation" ? "default" : "outline"} onClick={() => setMobilePane("translation")}>Translation</Button>
    </div>
    <div className="grid gap-4 lg:grid-cols-2">
      <label className={`block min-w-0 font-semibold ${mobilePane === "translation" ? "hidden lg:block" : ""}`}>Source text
        <Textarea name="sourceText" maxLength={200000} readOnly={pending}
          className="mt-1 min-h-80 font-normal leading-relaxed" value={sourceText} onChange={e => { sourceRefState.current = e.target.value; setSourceText(e.target.value); }} />
      </label>
      <label className={`block min-w-0 font-semibold ${mobilePane === "source" ? "hidden lg:block" : ""}`}>Translation
        <Textarea name="markdown" required maxLength={200000} readOnly={pending}
          className="mt-1 min-h-80 font-normal leading-relaxed" value={text} onChange={e => { translationRefState.current = e.target.value; setText(e.target.value); }} />
      </label>
    </div>
    <Card className="space-y-3 p-4" accent="cyan">
      <h3 className="font-bold">Translation assistant</h3>
      {data.providers.length ? <>
        <div className="grid gap-3 sm:grid-cols-3">
          <label>Provider<select value={providerId} onChange={e => setProviderId(e.target.value)} className="mt-1 w-full rounded-[4px] border border-[#DDD5CA] bg-[#FBF8F3] p-2 text-sm text-[#1D1A24] outline-none focus:border-[#3F52CE] focus:ring-2 focus:ring-[#3F52CE]/20 dark:border-[#3A3845] dark:bg-[#14131A] dark:text-[#F3EFE7] dark:focus:border-[#93A5FF]">
            {data.providers.map(provider => <option key={provider.id} value={provider.id}>{provider.name} · {provider.kind}</option>)}
          </select></label>
          <label>Source language<input value={sourceLanguage} onChange={e => setSourceLanguage(e.target.value)} className="mt-1 w-full rounded-[4px] border border-[#DDD5CA] bg-[#FBF8F3] p-2 text-sm text-[#1D1A24] outline-none focus:border-[#3F52CE] focus:ring-2 focus:ring-[#3F52CE]/20 dark:border-[#3A3845] dark:bg-[#14131A] dark:text-[#F3EFE7] dark:focus:border-[#93A5FF]" /></label>
          <label>Target language<input value={targetLanguage} onChange={e => setTargetLanguage(e.target.value)} className="mt-1 w-full rounded-[4px] border border-[#DDD5CA] bg-[#FBF8F3] p-2 text-sm text-[#1D1A24] outline-none focus:border-[#3F52CE] focus:ring-2 focus:ring-[#3F52CE]/20 dark:border-[#3A3845] dark:bg-[#14131A] dark:text-[#F3EFE7] dark:focus:border-[#93A5FF]" /></label>
        </div>
        <Button type="button" disabled={aiPending || pending || !sourceText.trim()} onClick={requestTranslation}>
          {aiPending ? "Translating…" : "Translate source"}
        </Button>
        <p className="text-xs text-muted-foreground">The selected provider will receive this source text. Its result stays editable and is not saved until you choose Save draft.</p>
      </> : <p className="text-sm">No enabled providers are configured. An administrator can add one in Translation providers.</p>}
      {aiMessage && <p role="status" className="text-sm">{aiMessage}</p>}
      {!!flags.length && <div className="space-y-1 text-sm font-semibold text-amber-700">
        {flags.map(flag => <p key={flag}>Review flag · {flag}</p>)}
      </div>}
    </Card>
    {history.some(entry => entry.id !== row.id) && <div className="space-y-2">
      <label className="font-semibold">Compare with an earlier revision<select value={compareId} onChange={e => setCompareId(e.target.value)} className="mt-1 w-full rounded-[4px] border border-[#DDD5CA] bg-[#FBF8F3] p-2 text-sm text-[#1D1A24] outline-none focus:border-[#3F52CE] focus:ring-2 focus:ring-[#3F52CE]/20 dark:border-[#3A3845] dark:bg-[#14131A] dark:text-[#F3EFE7] dark:focus:border-[#93A5FF]">
        <option value="">Choose a saved revision</option>
        {history.filter(entry => entry.id !== row.id).map(entry => <option key={entry.id} value={entry.id}>r{entry.number} · {labels[entry.state]}</option>)}
      </select></label>
      {prior && <div className="grid gap-3 lg:grid-cols-2">
        <Card className="max-h-72 overflow-auto p-4"><h4 className="mb-2 font-bold">Earlier translation · r{prior.number}</h4><pre className="whitespace-pre-wrap font-sans">{prior.markdown}</pre></Card>
        <Card className="max-h-72 overflow-auto p-4"><h4 className="mb-2 font-bold">Current translation · r{row.number}</h4><pre className="whitespace-pre-wrap font-sans">{text}</pre></Card>
      </div>}
    </div>}
    <div className="flex flex-wrap gap-3">
      <Button disabled={pending} name="intent" value="save">Save draft</Button>
      <Button disabled={pending} name="intent" value="submit" variant="outline">Request review</Button>
    </div>
  </div>;
}

function Snapshot({ row }: { row: Entry }) {
  return <div className="mt-4 space-y-3 break-words">
    <h3 className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">{row.title}</h3>
    {row.author && <p className="text-sm">Translation by {row.author}</p>}
    {row.sourceRef && <p className="text-sm text-muted-foreground">Private source · {row.sourceRef}</p>}
    <div className={row.sourceText ? "grid gap-4 lg:grid-cols-2" : ""}>
      {row.sourceText && <section><h4 className="mb-2 font-semibold">Source</h4><pre className="max-h-96 overflow-auto whitespace-pre-wrap font-sans">{row.sourceText}</pre></section>}
      <section><h4 className="mb-2 font-semibold">Translation</h4><article className="whitespace-pre-wrap leading-relaxed">{row.markdown}</article></section>
    </div>
    {row.reviewedAt && <p className="border-t pt-3 text-sm">{labels[row.state]}{row.reviewer && ` by ${row.reviewer}`} · {row.reviewedAt.toISOString().slice(0, 10)} UTC</p>}
    {row.note && <p className="whitespace-pre-wrap">{row.note}</p>}
  </div>;
}

export function RevisionPanel({ data, back }: { data: Workspace; back: string }) {
  const [result, action, pending] = useActionState(revisionAction, null);
  const [glossaryResult, glossaryAction, glossaryPending] = useActionState(saveGlossary, null);
  const current = data.history[0];
  const selected = data.history.find(row => row.selected);
  const live = data.history.find(row => row.live);
  const choices = data.history.filter(row => row.state === "APPROVED" && !row.selected);
  const conflict = result?.conflict;
  return <section className="mx-auto my-5 max-w-4xl space-y-6">
    <Link href={back} className="font-semibold underline">← {back === "/contribute" ? "Assignments" : "Chapters"}</Link>
    <header className="space-y-2">
      <p className="text-sm text-muted-foreground">{data.novel} · Chapter {data.serial}</p>
      <h1 className="break-words font-[family-name:var(--font-newsreader)] text-3xl font-medium leading-tight tracking-[-0.03em]">{current.title}</h1>
      <div className="flex flex-wrap gap-2">
        <Badge variant="secondary">Revision {current.number} · {labels[current.state]}</Badge>
        <Badge variant="outline">{live ? `Live · r${live.number}` : "Unpublished"}</Badge>
        {selected && <Badge variant="outline">Selected · r{selected.number}</Badge>}
      </div>
    </header>
    {data.timing?.releasedAt && <p className="text-sm">
      First release · {data.timing.releasedAt.toUTCString()}<br />
      Public access · {data.timing.publicAt?.toUTCString()}
      {data.timing.revisedAt && <><br />Last correction · {data.timing.revisedAt.toUTCString()}</>}
    </p>}
    {result && <div role="status" className="rounded-lg border-2 bg-card p-4 font-semibold">
      {result.error || result.message}
    </div>}
    {data.admin && (choices.length > 0 || selected) && <Card accent="cyan" className="space-y-4 p-5">
      <h2 className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">Release selection</h2>
      {choices.map(row => <form key={row.id} action={action} className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
        <Fields row={row} data={data} />
        {selected && <input type="hidden" name="previous" value={selected.id} />}
        <span className="break-words">r{row.number} · {row.title}</span>
        <Button name="intent" value="select" disabled={pending} variant="outline">
          {selected ? `Replace r${selected.number} with r${row.number}` : `Select r${row.number} for release`}
        </Button>
      </form>)}
      {selected && !selected.live && <form action={action} className="space-y-3 border-t pt-3">
        <Fields row={selected} data={data} />
        {live ? <p className="text-sm">Applying this correction keeps the original release date and access.</p> : <>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="font-semibold">Release time (UTC)
              <Input type="datetime-local" name="schedule" defaultValue={data.timing?.scheduledAt?.toISOString().slice(0, 16)} />
            </label>
            <label className="font-semibold">Early access in days
              <Input type="number" required name="days" min={0} max={3650} defaultValue={data.timing?.delayDays ?? 7} />
            </label>
          </div>
          <p className="text-sm">Early access starts at publication. Use zero for immediate public access. Publishing now also releases consecutive overdue chapters.</p>
          {data.timing?.scheduledAt && <p className="font-semibold">Scheduled · {data.timing.scheduledAt.toUTCString()}</p>}
          <div className="flex flex-wrap gap-2">
            <Button name="intent" value="schedule" disabled={pending} variant="outline">
              {data.timing?.scheduledAt ? "Update schedule" : "Schedule release"}
            </Button>
            {data.timing?.scheduledAt && <Button name="intent" value="cancel" disabled={pending} variant="outline">Cancel schedule</Button>}
          </div>
        </>}
        <Button name="intent" value="release" disabled={pending}>
          {live ? `Apply correction r${selected.number}` : `Publish r${selected.number}`}
        </Button>
      </form>}
    </Card>}

    {current.state === "IN_REVIEW" ? <Card accent="purple" className="p-5">
      <h2 className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">{data.canReview ? "Review submission" : "Waiting for review"}</h2>
      <Snapshot row={current} />
      {data.canReview && <form action={action} className="mt-6 space-y-3 border-t pt-4">
        <Fields row={current} data={data} />
        <label className="block font-semibold">Review note
          <Textarea name="note" maxLength={4000} placeholder="Required when requesting changes" />
        </label>
        <div className="flex flex-wrap gap-3">
          <Button name="intent" value="approve" disabled={pending}>Approve r{current.number}</Button>
          <Button name="intent" value="changes" disabled={pending} variant="outline">Request changes</Button>
        </div>
      </form>}
    </Card> : data.canWrite && <>
      {current.note && <Card accent="yellow" className="whitespace-pre-wrap break-words p-4">Review note · {current.note}</Card>}
      <div className={conflict ? "grid gap-4 lg:grid-cols-2" : ""}>
        <Card accent="purple" className="min-w-0 p-5">
          <form action={action}>
            <Fields row={current} data={data} />
            <Editor key={`${current.id}-${current.version}`} data={data} row={current} history={data.history} pending={pending || !!conflict} />
          </form>
        </Card>
        {conflict && <Card accent="yellow" className="min-w-0 space-y-3 break-words p-5">
          <h2 className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">Saved copy · r{conflict.number}, version {conflict.version}</h2>
          <p>{conflict.title}</p>
          <p>{conflict.sourceRef}</p>
          {conflict.sourceText && <details><summary className="cursor-pointer font-semibold">Saved source text</summary><pre className="whitespace-pre-wrap font-sans">{conflict.sourceText}</pre></details>}
          <p className="whitespace-pre-wrap">{conflict.markdown}</p>
          <p>Copy any unsaved work before reloading.</p>
          <Button variant="outline" onClick={() => window.location.reload()}>Reload saved copy</Button>
        </Card>}
      </div>
    </>}

    {(data.canWrite || data.canReview) && <Card className="space-y-4 p-5" accent="yellow">
      <h2 className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">Novel glossary</h2>
      <p className="text-sm">Preferred terms are included in provider requests for this novel.</p>
      {data.glossary.map(term => <div key={term.id} className="flex flex-wrap items-start justify-between gap-3 border-t pt-3">
        <p><strong>{term.sourceTerm}</strong> → {term.preferredTranslation}{term.note && <span className="block text-sm text-muted-foreground">{term.note}</span>}</p>
        <form action={removeGlossary}><input type="hidden" name="novelId" value={data.novelId} /><input type="hidden" name="chapterId" value={data.id} /><input type="hidden" name="id" value={term.id} /><Button type="submit" variant="outline" size="sm">Remove</Button></form>
      </div>)}
      {glossaryResult?.error && <p role="alert">{glossaryResult.error}</p>}
      {glossaryResult?.success && <p role="status">Glossary term saved.</p>}
      <form action={glossaryAction} className="grid gap-3 border-t pt-3 sm:grid-cols-2">
        <input type="hidden" name="novelId" value={data.novelId} /><input type="hidden" name="chapterId" value={data.id} />
        <label>Source term<Input name="sourceTerm" required maxLength={300} disabled={glossaryPending} /></label>
        <label>Preferred translation<Input name="preferredTranslation" required maxLength={300} disabled={glossaryPending} /></label>
        <label className="sm:col-span-2">Translator note<Input name="note" maxLength={1000} disabled={glossaryPending} /></label>
        <Button disabled={glossaryPending} className="sm:col-span-2">Save glossary term</Button>
      </form>
    </Card>}

    <h2 className="font-[family-name:var(--font-newsreader)] text-2xl font-semibold">Revision history</h2>
    {data.history.map(row => <details key={row.id} className="rounded-[4px] border border-[#E4DDD3] bg-white p-4 dark:border-[#302E3A] dark:bg-[#1B1A22]">
      <summary className="cursor-pointer font-semibold">r{row.number} · {labels[row.state]} · v{row.version}
        {row.own && " · Yours"}{row.selected && " · Selected"}{row.live && " · Live"}
      </summary>
      <Snapshot row={row} />
    </details>)}
  </section>;
}
