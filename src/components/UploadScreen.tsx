import { useState, type DragEvent } from 'react';
import { AlertCircle, FileText, Loader2, Lock, PlayCircle, RotateCw, Upload } from 'lucide-react';
import type { Language } from '@shared/types';
import type { CopyDictionary } from '@src/lib/i18n';
import { validatePdfUpload, type UploadPrecheckErrorCode } from '@src/lib/upload-check';
import { LanguageSwitcher } from './LanguageSwitcher';

interface UploadScreenProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  copy: CopyDictionary;
  isLoading: boolean;
  error: string | null;
  onFileSelected: (file: File) => void;
  onPickFileClick: () => void;
  onTrySample: () => void;
  onTryDemo: () => void;
  onRetry?: () => void;
  onClearError: () => void;
}

export function UploadScreen({
  language,
  onLanguageChange,
  copy,
  isLoading,
  error,
  onFileSelected,
  onPickFileClick,
  onTrySample,
  onTryDemo,
  onRetry,
  onClearError,
}: UploadScreenProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [precheckErrorCode, setPrecheckErrorCode] = useState<UploadPrecheckErrorCode | null>(null);

  const displayedError = error ?? (precheckErrorCode ? copy.errors[precheckErrorCode] : null);

  function handleClearDisplayedError() {
    setPrecheckErrorCode(null);
    onClearError();
  }

  function handleDragOver(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    if (!isLoading) setIsDragging(true);
  }

  function handleDragLeave(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
  }

  async function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    if (isLoading) return;
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    setPrecheckErrorCode(null);
    const check = await validatePdfUpload(file);
    if (!check.ok) {
      setPrecheckErrorCode(check.code);
      return;
    }
    onFileSelected(file);
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:py-16">
      <section className="grid items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="flex flex-col justify-center lg:col-span-6">
          <div className="mb-6">
            <LanguageSwitcher language={language} onChange={onLanguageChange} />
          </div>

          <h1 className="max-w-xl text-3xl font-bold tracking-tight text-balance text-slate-900 sm:text-4xl lg:text-[2.75rem] lg:leading-[1.12]">
            {copy.landing.headline}
          </h1>

          <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
            {copy.landing.subtitle}
          </p>

          <p className="mt-8 border-t border-slate-200 pt-5 text-sm text-balance text-slate-500">
            {copy.landing.stepsLine}
          </p>
        </div>

        <div className="flex flex-col lg:col-span-6">
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={(e) => void handleDrop(e)}
            className={`flex min-h-[320px] flex-1 flex-col items-center justify-center rounded-xl border bg-white p-8 text-center transition-colors ${
              isDragging
                ? 'border-teal-700 bg-teal-50/40'
                : 'border-dashed border-slate-300'
            }`}
          >
            {isLoading ? (
              <div className="flex w-full max-w-sm flex-col items-center">
                <Loader2 className="h-9 w-9 animate-spin text-teal-700" aria-hidden="true" />
                <h2 className="mt-4 text-lg font-semibold text-slate-900">
                  {copy.landing.readingTitle}
                </h2>
                <p className="mt-1 text-sm text-slate-500">{copy.landing.readingSubtitle}</p>
                <ul className="mt-6 w-full space-y-2.5 border-t border-slate-200 pt-5 text-left text-sm text-slate-600">
                  <li>{copy.landing.readingStep1}</li>
                  <li>{copy.landing.readingStep2}</li>
                  <li>{copy.landing.readingStep3}</li>
                </ul>
              </div>
            ) : displayedError ? (
              <div className="flex w-full max-w-sm flex-col items-center" role="alert">
                <AlertCircle className="h-9 w-9 text-red-700" aria-hidden="true" />
                <p className="mt-3 text-sm leading-relaxed font-medium text-red-800">
                  {displayedError}
                </p>
                {onRetry && !precheckErrorCode ? (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="mt-6 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 text-sm font-medium leading-relaxed text-white whitespace-nowrap transition-colors hover:bg-teal-800"
                  >
                    <RotateCw className="h-4 w-4" aria-hidden="true" />
                    {copy.landing.tryAgain}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    handleClearDisplayedError();
                    onPickFileClick();
                  }}
                  className={
                    onRetry && !precheckErrorCode
                      ? 'mt-2.5 inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium leading-relaxed text-slate-700 whitespace-nowrap transition-colors hover:bg-slate-50 hover:text-slate-900'
                      : 'mt-6 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 text-sm font-medium leading-relaxed text-white whitespace-nowrap transition-colors hover:bg-teal-800'
                  }
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  {copy.landing.tryAnother}
                </button>
                <button
                  type="button"
                  onClick={handleClearDisplayedError}
                  className="mt-2 min-h-[40px] px-3 text-sm font-medium leading-relaxed text-slate-600 underline decoration-slate-400 underline-offset-4 transition-colors hover:text-slate-900"
                >
                  {copy.landing.backToUpload}
                </button>
              </div>
            ) : (
              <div className="flex w-full max-w-sm flex-col items-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <FileText className="h-6 w-6" aria-hidden="true" />
                </div>
                <h2 className="mt-4 text-lg font-semibold text-slate-900">
                  {copy.landing.dropTitle}
                </h2>
                <p className="mt-1.5 text-sm text-balance text-slate-500">{copy.landing.dropSubtitle}</p>

                <button
                  type="button"
                  onClick={onPickFileClick}
                  className="mt-6 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-6 text-sm font-semibold text-white whitespace-nowrap transition-colors hover:bg-teal-800 sm:w-auto"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  {copy.landing.chooseFile}
                </button>

                <button
                  type="button"
                  onClick={onTryDemo}
                  className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-teal-700/45 bg-teal-50/50 px-5 text-sm font-semibold text-teal-900 transition-colors hover:border-teal-700 hover:bg-teal-50 sm:w-auto"
                >
                  <PlayCircle className="h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
                  <span>{copy.landing.demoMode}</span>
                </button>
                <p className="mt-1.5 text-xs text-balance text-slate-500">
                  {copy.landing.demoModeNote}
                </p>

                <div className="mt-4 flex flex-col items-center gap-1 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={onTrySample}
                    className="min-h-[36px] px-2 text-xs font-medium text-slate-600 underline decoration-slate-300 underline-offset-4 transition-colors hover:text-teal-900 hover:decoration-teal-700"
                  >
                    {copy.landing.trySample}
                  </button>
                  <p className="text-xs text-balance text-slate-500">{copy.landing.sampleNote}</p>
                </div>
              </div>
            )}
          </div>

          <p className="mt-3 flex items-center justify-center gap-2 text-center text-xs text-balance text-slate-500">
            <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
            <span>{copy.landing.privacyLine}</span>
          </p>
        </div>
      </section>

      <section id="how-it-works" className="mt-20 scroll-mt-20">
        <h2 className="text-xl font-semibold tracking-tight text-slate-900">
          {copy.landing.howTitle}
        </h2>
        <div className="mt-6 grid gap-8 md:grid-cols-3">
          <div className="border-t border-slate-200 pt-5">
            <h3 className="text-base font-semibold text-slate-900">{copy.landing.how1Title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{copy.landing.how1Body}</p>
          </div>
          <div className="border-t border-slate-200 pt-5">
            <h3 className="text-base font-semibold text-slate-900">{copy.landing.how2Title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{copy.landing.how2Body}</p>
          </div>
          <div className="border-t border-slate-200 pt-5">
            <h3 className="text-base font-semibold text-slate-900">{copy.landing.how3Title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{copy.landing.how3Body}</p>
          </div>
        </div>
      </section>

      <section id="privacy" className="mt-16 scroll-mt-20">
        <h2 className="text-xl font-semibold tracking-tight text-slate-900">
          {copy.landing.privacyTitle}
        </h2>
        <div className="mt-6 grid gap-8 md:grid-cols-3">
          <div className="border-t border-slate-200 pt-5">
            <h3 className="text-base font-semibold text-slate-900">{copy.landing.privacy1Title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {copy.landing.privacy1Body}
            </p>
          </div>
          <div className="border-t border-slate-200 pt-5">
            <h3 className="text-base font-semibold text-slate-900">{copy.landing.privacy2Title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {copy.landing.privacy2Body}
            </p>
          </div>
          <div className="border-t border-slate-200 pt-5">
            <h3 className="text-base font-semibold text-slate-900">{copy.landing.privacy3Title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {copy.landing.privacy3Body}
            </p>
          </div>
        </div>
      </section>

      <footer className="mt-20 border-t border-slate-200 pt-6 text-xs text-slate-500">
        {copy.landing.footerNote}
      </footer>
    </div>
  );
}
