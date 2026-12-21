'use client';
import { useState, useEffect, useCallback } from 'react';
import { ChevronRight, Folder, FileText, Video, BookOpen, ClipboardList, ExternalLink, Home, RefreshCw, AudioLines } from 'lucide-react';
import { useStudent } from '@/contexts/StudentContext';
import { useStudyMaterials } from '@/features/study-materials/hooks/useStudyMaterials';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { Button } from '@/shared/components/ui/Button';
import { Spinner } from '@/shared/components/ui/Spinner';
import { fetchStudentFolders } from '@/features/study-materials/services/study-materials.service';
import type { StudyFolder, MaterialType } from '@/features/study-materials/types/study-materials.types';
import { MATERIAL_TYPE_META as META } from '@/features/study-materials/types/study-materials.types';

const TYPE_ICONS: Record<MaterialType, React.ComponentType<{ className?: string }>> = {
  pdf:           FileText,
  video_link:    Video,
  note:          BookOpen,
  assignment:    ClipboardList,
  practice_exam: BookOpen,
  link:          ExternalLink,
  recording:     AudioLines,
};

export function MaterialsBrowserPage() {
  const { student } = useStudent();
  const [allFolders, setAllFolders] = useState<StudyFolder[]>([]);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [breadcrumb, setBreadcrumb] = useState<StudyFolder[]>([]);
  const materialHook = useStudyMaterials(student?.id ?? '');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const loadFolders = useCallback(async () => {
    if (!student) {
      setAllFolders([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(false);
    try {
      setAllFolders(await fetchStudentFolders(student.id));
    } catch {
      setLoadError(true);
      setAllFolders([]);
    } finally {
      setLoading(false);
    }
  }, [student]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadFolders(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadFolders]);

  const subFolders = allFolders.filter((f) => f.parent_id === activeFolderId);

  const handleOpen = (folder: StudyFolder) => {
    setActiveFolderId(folder.id);
    setBreadcrumb((prev) => [...prev, folder]);
    void materialHook.load(folder.id);
  };

  const handleBreadcrumbClick = (idx: number) => {
    if (idx < 0) {
      setActiveFolderId(null);
      setBreadcrumb([]);
      return;
    }
    const folder = breadcrumb[idx];
    setActiveFolderId(folder.id);
    setBreadcrumb((prev) => prev.slice(0, idx + 1));
    void materialHook.load(folder.id);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight text-orbit-ink">Study materials</h1>
        <p className="mt-1 text-sm text-orbit-muted">Browse notes, videos, and resources from your teachers.</p>
      </div>

      {/* Breadcrumb */}
      <nav aria-label="Folder breadcrumb" className="flex min-w-0 items-center gap-1 text-sm">
        <button type="button" onClick={() => handleBreadcrumbClick(-1)} className="ui-link inline-flex shrink-0 items-center gap-1">
          <Home className="h-4 w-4" /> Materials
        </button>
        {breadcrumb.map((f, i) => (
          <span key={f.id} className="flex items-center gap-1">
            <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
            <button type="button" onClick={() => handleBreadcrumbClick(i)} className="ui-link max-w-[120px] truncate">{f.name}</button>
          </span>
        ))}
      </nav>

      {loading ? <div className="flex justify-center py-16"><Spinner size="lg" /></div> : loadError ? (
        <EmptyState icon={Folder} title="Could not load study materials" description="No folder list is shown as empty until the connection succeeds." action={<Button variant="secondary" size="sm" icon={<RefreshCw className="h-4 w-4" />} onClick={() => void loadFolders()}>Retry</Button>} />
      ) : (
        <div className="space-y-6">
          {/* Subfolders */}
          {subFolders.length > 0 && (
            <div>
              <h2 className="mb-1 font-display text-lg font-semibold text-orbit-ink">Folders</h2>
              <div className="divide-y divide-orbit-line">
                {subFolders.map((f) => (
                  <button type="button" key={f.id} onClick={() => handleOpen(f)}
                    className="group flex w-full items-center gap-3 py-3 text-left transition-colors hover:bg-orbit-bg">
                    <Folder aria-hidden="true" className="h-4 w-4 shrink-0 text-orbit-muted" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-orbit-ink">{f.name}</span>
                    <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-orbit-muted transition-transform group-hover:translate-x-0.5" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Materials */}
          {activeFolderId && (
            <div>
              <h2 className="mb-1 font-display text-lg font-semibold text-orbit-ink">Materials</h2>
              {materialHook.loading ? <div className="flex justify-center py-8"><Spinner /></div>
                : materialHook.error ? <EmptyState icon={BookOpen} title="Materials unavailable" description="This folder could not be loaded." action={<Button variant="secondary" size="sm" onClick={() => void materialHook.load(activeFolderId)}>Retry</Button>} />
                : materialHook.materials.length === 0
                  ? <EmptyState icon={BookOpen} title="No materials" description="No materials in this folder yet." />
                  : (
                    <div className="divide-y divide-orbit-line">
                      {materialHook.materials.map((m) => {
                        const Icon = TYPE_ICONS[m.material_type as MaterialType] ?? FileText;
                        const meta = META[m.material_type as MaterialType];
                        const url = m.file_url ?? m.external_url;
                        return (
                          <a key={m.id} href={url ?? '#'} target={url ? '_blank' : undefined} rel={url ? 'noopener noreferrer' : undefined}
                            className="group flex items-start gap-3 py-3 transition-colors hover:bg-orbit-bg">
                            <Icon aria-hidden="true" className={`mt-0.5 h-4 w-4 shrink-0 ${meta?.color ?? 'text-orbit-muted'}`} />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-orbit-ink group-hover:text-orbit-pine">{m.title}</p>
                              <span className="text-xs text-orbit-muted">{meta?.label}</span>
                              {m.description && <p className="mt-0.5 line-clamp-1 text-xs text-orbit-muted">{m.description}</p>}
                            </div>
                            {url && <ExternalLink aria-hidden="true" className="h-4 w-4 shrink-0 text-orbit-muted opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100" />}
                          </a>
                        );
                      })}
                    </div>
                  )
              }
            </div>
          )}

          {subFolders.length === 0 && !activeFolderId && (
            <EmptyState icon={Folder} title="Nothing here yet" description="Your teachers haven't added materials to this section." />
          )}
        </div>
      )}
    </div>
  );
}
