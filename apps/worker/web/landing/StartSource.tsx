import { Tabs } from '@base-ui/react/tabs';
import {
  HTML_ACCEPT,
  MAX_HTML_BYTES,
  MAX_UPLOAD_BYTES,
  MAX_ZIP_BYTES,
  UPLOAD_FORMATS,
  UPLOAD_IMAGE_ACCEPT,
  ZIP_ACCEPT,
} from '@marklayer/types/uploads';
import { cn } from '@marklayer/ui/cn';
import { useSignal } from '@preact/signals';
import { FileCode, FileText, Image, type LucideIcon } from 'lucide-preact';
import { capture } from '../analytics';
import type { UploadKind } from '../projects';
import { navigateTo, withScheme } from '../projects';
import { useLandingUpload } from './useLandingUpload';

type Source = 'website' | UploadKind;

const SOURCES: { id: Source; label: string }[] = [
  { id: 'website', label: 'Website' },
  { id: 'pdf', label: 'PDF' },
  { id: 'image', label: 'Image' },
  { id: 'html', label: 'HTML' },
];

const isSource = (v: unknown): v is Source => SOURCES.some((s) => s.id === v);

const MB = 1024 * 1024;
const LIMIT = `up to ${MAX_UPLOAD_BYTES / MB}MB`;
// Read off the sniffer's table, so the hint cannot name a format the server refuses.
const IMAGE_NAMES = new Intl.ListFormat('en-US', { type: 'disjunction' }).format(
  UPLOAD_FORMATS.filter((f) => f.contentType.startsWith('image/')).map((f) => f.extension.toUpperCase()),
);

const FILES: Record<UploadKind, { icon: LucideIcon; prompt: string; action: string; accept: string; hint: string }> = {
  pdf: {
    icon: FileText,
    prompt: 'Drop a PDF here',
    action: 'Choose PDF',
    accept: 'application/pdf',
    hint: `Any PDF ${LIMIT}`,
  },
  image: {
    icon: Image,
    prompt: 'Drop or paste an image',
    action: 'Choose image',
    accept: UPLOAD_IMAGE_ACCEPT,
    hint: `${IMAGE_NAMES}, ${LIMIT}`,
  },
  html: {
    icon: FileCode,
    prompt: 'Drop an HTML file or a zip',
    action: 'Choose file',
    accept: `${HTML_ACCEPT},${ZIP_ACCEPT}`,
    hint: `An HTML page up to ${MAX_HTML_BYTES / MB}MB, or a zip with its assets up to ${MAX_ZIP_BYTES / MB}MB`,
  },
};

const PILL_CLS =
  'inline-flex h-12 shrink-0 items-center justify-center rounded-full bg-ml-green px-6 text-ui-lg font-semibold text-ml-navy transition-colors';
const FIELD_CLS =
  'h-12 w-full min-w-0 rounded-full border-none bg-white text-ml-navy outline-none focus-visible:ring-2 focus-visible:ring-ml-green data-[dropping=true]:ring-2 data-[dropping=true]:ring-ml-green';

/** Scrolls to the start form and focuses whichever field its active tab shows. */
export function focusStart() {
  const field = Array.from(document.querySelectorAll<HTMLElement>('[data-start]')).find((el) => el.offsetParent);
  if (!field) return;
  field.scrollIntoView({ behavior: 'smooth', block: 'center' });
  field.focus({ preventScroll: true });
}

/**
 * Start a list from a site's address, or from a PDF, an image or an HTML page (or zip). A file or link
 * dropped anywhere on the page is taken under any tab: the tabs follow what is being dragged, and a
 * file's kind while it uploads.
 */
export function StartSource() {
  const { fileInputRef, uploading, dragging, dragKind, uploadFile } = useLandingUpload();
  const source = useSignal<Source>('website');

  const dragged = dragKind.value === 'link' ? 'website' : dragKind.value;
  const tab = uploading.value ?? dragged ?? source.value;
  const choose = () => {
    if (!uploading.value) fileInputRef.current?.click();
  };

  return (
    <Tabs.Root
      value={tab}
      onValueChange={(v) => {
        if (!isSource(v) || v === source.value) return;
        source.value = v;
        capture('hero_source_selected', { source: v });
      }}
      className="mt-9 block w-full max-w-[480px]"
    >
      <Tabs.List
        activateOnFocus
        aria-label="What to review"
        className="relative inline-grid grid-cols-4 rounded-full bg-white/10 p-1"
      >
        {SOURCES.map(({ id, label }) => (
          <Tabs.Tab
            key={id}
            value={id}
            className="relative z-1 h-9 w-[4.75rem] cursor-pointer rounded-full border-none bg-transparent font-ui text-ui-lg font-medium text-white/75 transition-colors duration-200 hover:text-white data-active:text-ml-navy sm:w-24"
          >
            {label}
          </Tabs.Tab>
        ))}
        <Tabs.Indicator className="lp-seg-thumb" />
      </Tabs.List>

      <div class="mt-3">
        {/* Kept mounted so a half-typed address survives a look at the other tabs. */}
        <Tabs.Panel value="website" keepMounted tabIndex={-1}>
          <form
            class="flex flex-col gap-3 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              const el = e.currentTarget.elements.namedItem('url');
              if (!(el instanceof HTMLInputElement)) return;
              const input = el.value.trim();
              if (input) navigateTo({ url: withScheme(input), source: 'hero_form' });
            }}
          >
            {/* 16px `text-base`, not the ui step: iOS Safari zooms a focused field under 16px. */}
            <input
              id="start"
              data-start
              name="url"
              type="text"
              inputMode="url"
              autocomplete="url"
              aria-label="Website address"
              placeholder={dragKind.value === 'link' ? 'Release to open this link' : "Paste your site's address"}
              data-dropping={dragging.value && dragKind.value === 'link' ? 'true' : undefined}
              class={cn(FIELD_CLS, 'px-5 text-base placeholder:text-ml-navy/55 sm:flex-1')}
            />
            <button type="submit" class={cn(PILL_CLS, 'cursor-pointer border-none hover:bg-ml-btn-hover')}>
              Start a list
            </button>
          </form>
        </Tabs.Panel>

        {(['pdf', 'image', 'html'] as const).map((kind) => {
          const { icon: Icon, prompt, action } = FILES[kind];
          const busy = uploading.value === kind;
          return (
            <Tabs.Panel key={kind} value={kind} tabIndex={-1}>
              {/* One control, edge to edge: the whole field opens the picker, and the pill only says what a click does. */}
              <button
                type="button"
                data-start
                aria-label={busy ? 'Uploading…' : action}
                aria-describedby={`start-hint-${kind}`}
                aria-disabled={busy || undefined}
                onClick={choose}
                data-dropping={dragging.value ? 'true' : undefined}
                class={cn(
                  FIELD_CLS,
                  'group flex cursor-pointer items-center gap-3 py-0 pr-0 pl-5 text-left',
                  busy && 'cursor-progress',
                )}
              >
                <Icon size={18} class="shrink-0 text-ml-navy/55" aria-hidden="true" />
                <span class={cn('flex-1 truncate text-base', dragging.value ? 'text-ml-navy' : 'text-ml-navy/55')}>
                  {busy ? 'Uploading…' : dragging.value ? 'Release to open it' : prompt}
                </span>
                <span class={cn(PILL_CLS, 'group-hover:bg-ml-btn-hover', busy && 'opacity-60')}>{action}</span>
              </button>
              <p id={`start-hint-${kind}`} class="mt-3 mb-0 pl-5 text-ui text-white/70">
                {FILES[kind].hint}
              </p>
            </Tabs.Panel>
          );
        })}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept={FILES[tab === 'website' ? 'pdf' : tab].accept}
        hidden
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          // Cleared so picking the same file twice still fires.
          e.currentTarget.value = '';
          if (file) void uploadFile(file);
        }}
      />
    </Tabs.Root>
  );
}
