'use client';
import { useState, useEffect, useRef } from 'react';
import {
  FolderPlus, Plus, Folder, FolderOpen,
  FileText, Video, BookOpen, ClipboardList, X, Trash2,
  ExternalLink, Upload, LoaderCircle, RefreshCw, AudioLines,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useStudyFolders } from '@/features/study-materials/hooks/useStudyFolders';
import { useStudyMaterials } from '@/features/study-materials/hooks/useStudyMaterials';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { Button } from '@/shared/components/ui/Button';
import { Spinner } from '@/shared/components/ui/Spinner';
import type { StudyFolder, MaterialType } from '@/features/study-materials/types/study-materials.types';
import { MATERIAL_TYPE_META as META } from '@/features/study-materials/types/study-materials.types';

// ─── Icons per type ────────────────────────────────────────────────────────

const TYPE_ICONS: Record<MaterialType, React.ComponentType<{ className?: string }>> = {
  pdf:           FileText,
  video_link:    Video,
  note:          BookOpen,
  assignment:    ClipboardList,
  practice_exam: BookOpen,
  link:          ExternalLink,
  recording:     AudioLines,
};

// ─── Folder Tree ───────────────────────────────────────────────────────────

function FolderNode({
  folder, depth, activeId, onSelect, onDelete,
}: {
  folder: StudyFolder;
  depth: number;
  activeId: string | null;
  onSelect: (id: string) => void;
  onDelete: (id: string, name: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const isActive = activeId === folder.id;
  const hasChildren = (folder.children?.length ?? 0) > 0;

  return (
    <div>
      <div
        onClick={() => { setOpen((v) => !v); onSelect(folder.id); }}
        role="treeitem"
        aria-expanded={hasChildren ? open : undefined}
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            setOpen((value) => !value);
            onSelect(folder.id);
          }
        }}
        className={`group flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-orbit-pine
          ${isActive ? 'bg-orbit-pine-bg font-medium text-orbit-pine' : 'text-orbit-ink hover:bg-orbit-bg'}`}
        style={{ paddingLeft: `${12 + depth * 16}px` }}
      >
        {hasChildren
          ? (open ? <FolderOpen className="w-4 h-4 shrink-0" /> : <Folder className="w-4 h-4 shrink-0" />)
          : <Folder className="w-4 h-4 shrink-0 opacity-60" />
        }
        <span className="flex-1 truncate">{folder.name}</span>
        <button
          type="button"
          aria-label={`Delete ${folder.name} folder`}
          onClick={(e) => { e.stopPropagation(); onDelete(folder.id, folder.name); }}
          className="ui-icon-button opacity-100 transition-[color,background-color,border-color,box-shadow,transform] sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
      {open && hasChildren && folder.children?.map((child) => (
        <FolderNode
          key={child.id} folder={child} depth={depth + 1}
          activeId={activeId} onSelect={onSelect} onDelete={onDelete}
        />
      ))}
    </div>
  );
}

// ─── Create Folder Modal ────────────────────────────────────────────────────

function CreateFolderModal({
  parentId, onClose, onCreate,
}: { parentId: string | null; onClose: () => void; onCreate: (name: string, parentId: string | null) => Promise<void> }) {
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    await onCreate(name.trim(), parentId);
    setSaving(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="presentation">
      <section className="ui-card--dialog w-full max-w-sm p-6" role="dialog" aria-modal="true" aria-labelledby="new-folder-title">
        <h2 id="new-folder-title" className="mb-4 font-display text-lg font-semibold text-orbit-ink">
          {parentId ? 'New Subfolder' : 'New Folder'}
        </h2>
        <form onSubmit={submit} className="space-y-4">
          <label htmlFor="new-folder-name" className="sr-only">Folder name</label>
          <input
            id="new-folder-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Aptitude → Reasoning"
            className="ui-input"
          />
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="ui-btn ui-btn--secondary flex-1">Cancel</button>
            <button type="submit" disabled={saving || !name.trim()} className="ui-btn ui-btn--primary flex-1">
              {saving ? 'Creating…' : 'Create'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

// ─── Add Material Modal ─────────────────────────────────────────────────────

function AddMaterialModal({
  folderId, onClose, onAdd,
}: {
  folderId: string;
  onClose: () => void;
  onAdd: (params: { folderId: string; title: string; materialType: string; file?: File | null; externalUrl?: string; description?: string }) => Promise<unknown>;
}) {
  const [form, setForm] = useState({ title: '', materialType: 'pdf' as MaterialType, externalUrl: '', description: '' });
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const needsFile = form.materialType === 'pdf';
  const needsUrl  = form.materialType === 'video_link';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) { toast.error('Title required'); return; }
    if (needsFile && !file) { toast.error('Please upload a PDF file'); return; }
    if (needsUrl && !form.externalUrl.trim()) { toast.error('URL required for video links'); return; }
    setSaving(true);
    await onAdd({
      folderId,
      title: form.title,
      materialType: form.materialType,
      file: needsFile ? file : null,
      externalUrl: needsUrl ? form.externalUrl : undefined,
      description: form.description || undefined,
    });
    setSaving(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="presentation">
      <section className="ui-card--dialog w-full max-w-md max-h-[90vh] overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby="add-material-title">
        <div className="flex items-center justify-between border-b border-orbit-line px-6 py-4">
          <h2 id="add-material-title" className="font-display text-lg font-semibold text-orbit-ink">Add material</h2>
          <button onClick={onClose} aria-label="Close add material" className="grid h-9 w-9 place-items-center rounded-lg text-orbit-muted hover:bg-orbit-bg"><X className="h-5 w-5" /></button>
        </div>
        <form onSubmit={submit} className="p-6 space-y-4">
          <div>
            <label htmlFor="material-title" className="ui-field__label mb-1.5 block">Title <span className="text-orbit-clay-ink">*</span></label>
            <input value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              id="material-title"
              placeholder="e.g. Blood Relations Notes" required
              className="ui-input w-full" />
          </div>
          <div>
            <label htmlFor="material-type" className="ui-field__label mb-1.5 block">Type</label>
            <select value={form.materialType} onChange={(e) => setForm((p) => ({ ...p, materialType: e.target.value as MaterialType }))}
              id="material-type" className="ui-input w-full">
              {(Object.keys(META) as MaterialType[]).map((t) => (
                <option key={t} value={t}>{META[t].label}</option>
              ))}
            </select>
          </div>
          {needsFile && (
            <div>
              <label className="ui-field__label mb-1.5 block">PDF file <span className="text-orbit-clay-ink">*</span></label>
              <button type="button" className="w-full cursor-pointer rounded-md border border-dashed border-orbit-line p-4 text-center transition-colors hover:border-orbit-pine hover:bg-orbit-bg"
                onClick={() => fileRef.current?.click()}>
                {file
                  ? <p className="text-sm text-gray-700">{file.name}</p>
                  : <><Upload className="w-6 h-6 text-gray-400 mx-auto mb-1" /><p className="text-sm text-gray-500">Click to upload PDF</p></>
                }
              </button>
              <input ref={fileRef} type="file" accept="application/pdf" className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </div>
          )}
          {needsUrl && (
            <div>
              <label htmlFor="material-url" className="ui-field__label mb-1.5 block">Video URL <span className="text-orbit-clay-ink">*</span></label>
              <input type="url" value={form.externalUrl} onChange={(e) => setForm((p) => ({ ...p, externalUrl: e.target.value }))}
                id="material-url"
                placeholder="https://youtube.com/watch?v=..."
                className="ui-input w-full" />
            </div>
          )}
          <div>
            <label htmlFor="material-description" className="ui-field__label mb-1.5 block">Description (optional)</label>
            <textarea value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              id="material-description"
              rows={2} placeholder="Brief description…"
              className="ui-input w-full resize-none" />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={onClose} className="ui-btn ui-btn--secondary flex-1">Cancel</button>
            <button type="submit" disabled={saving}
              className="ui-btn ui-btn--primary flex-1 disabled:cursor-not-allowed">
              {saving ? <><LoaderCircle className="w-4 h-4 animate-spin" />Uploading…</> : 'Add Material'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────

export function MaterialsManagerPage() {
  const { user } = useAuth();
  const folderHook = useStudyFolders(user?.id ?? '');
  const materialHook = useStudyMaterials(user?.id ?? '');
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [showCreateFolder, setShowCreateFolder] = useState(false);
  const [showAddMaterial, setShowAddMaterial] = useState(false);

  const { load: loadFolders, tree, loading: foldersLoading, error: foldersError } = folderHook;
  const { load: loadMaterials, materials, loading: materialsLoading, error: materialsError } = materialHook;

  useEffect(() => {
    if (user?.id) void loadFolders();
  }, [user?.id, loadFolders]);

  useEffect(() => {
    if (activeFolderId) void loadMaterials(activeFolderId);
  }, [activeFolderId, loadMaterials]);

  const handleSelectFolder = (id: string) => setActiveFolderId(id);

  const handleDeleteFolder = async (id: string, name: string) => {
    if (!confirm(`Delete folder "${name}" and all its contents? This cannot be undone.`)) return;
    await folderHook.remove(id);
    if (activeFolderId === id) setActiveFolderId(null);
  };

  const activeFolder = folderHook.folders.find((f) => f.id === activeFolderId);

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight text-orbit-ink">Study materials</h1>
        <p className="mt-1 text-sm text-orbit-muted">Organize and share resources with your batches.</p>
      </header>
      <div className="grid min-h-[65vh] grid-cols-1 gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
      {/* Left: folder tree */}
      <aside className="min-w-0 lg:border-r lg:border-orbit-line lg:pr-5">
        <div className="flex items-center justify-between pb-3">
          <h2 className="text-sm font-semibold text-orbit-ink">Folders</h2>
          <button onClick={() => setShowCreateFolder(true)} className="ui-icon-button" aria-label="New root folder" title="New root folder">
            <FolderPlus className="w-4 h-4" />
          </button>
        </div>
        <div className="max-h-[65vh] overflow-y-auto py-1">
          {foldersLoading
            ? <div className="flex justify-center py-8"><Spinner /></div>
            : foldersError
              ? <EmptyState icon={Folder} title="Folders unavailable" description="The folder list could not be loaded." action={<Button variant="secondary" size="sm" icon={<RefreshCw className="h-4 w-4" />} onClick={() => void loadFolders()}>Retry</Button>} />
            : tree.length === 0
              ? <p className="text-xs text-gray-400 text-center px-4 py-8">No folders yet. Click + to create one.</p>
              : tree.map((f) => (
                  <FolderNode key={f.id} folder={f} depth={0}
                    activeId={activeFolderId}
                    onSelect={handleSelectFolder}
                    onDelete={handleDeleteFolder} />
                ))
          }
        </div>
      </aside>

      {/* Right: folder contents */}
      <section className="min-w-0">
        {!activeFolderId ? (
          <div className="flex-1 flex items-center justify-center">
            <EmptyState icon={Folder} title="Select a folder" description="Choose a folder from the left to view its materials." />
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-orbit-line pb-4">
              <div>
                <h2 className="font-display text-xl font-semibold text-orbit-ink">{activeFolder?.name ?? 'Folder'}</h2>
                <p className="mt-0.5 text-sm text-orbit-muted">{materials.length} item{materials.length !== 1 ? 's' : ''}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button onClick={() => setShowCreateFolder(true)}
                  className="ui-btn ui-btn--secondary ui-btn--sm">
                  <FolderPlus className="w-4 h-4" /> Subfolder
                </button>
                <button onClick={() => setShowAddMaterial(true)}
                  className="ui-btn ui-btn--primary ui-btn--sm">
                  <Plus className="w-4 h-4" /> Add Material
                </button>
              </div>
            </div>

            <div className="overflow-y-auto pt-4">
              {materialsLoading ? (
                <div className="flex justify-center py-12"><Spinner /></div>
              ) : materialsError ? (
                <EmptyState icon={BookOpen} title="Materials unavailable" description="The contents of this folder could not be loaded." action={<Button variant="secondary" size="sm" icon={<RefreshCw className="h-4 w-4" />} onClick={() => void loadMaterials(activeFolderId)}>Retry</Button>} />
              ) : materials.length === 0 ? (
                <EmptyState icon={BookOpen} title="No materials yet" description="Click 'Add Material' to upload PDFs, videos, or notes." />
              ) : (
                <div className="divide-y divide-orbit-line">
                  {materials.map((m) => {
                    const Icon = TYPE_ICONS[m.material_type as MaterialType] ?? FileText;
                    const meta = META[m.material_type as MaterialType];
                    const url = m.file_url ?? m.external_url;
                    return (
                      <article key={m.id} className="group flex flex-wrap items-start gap-x-4 gap-y-2 py-4 first:pt-1">
                        <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${meta?.color ?? 'text-orbit-muted'}`} aria-hidden="true" />
                          <div className="flex-1 min-w-0">
                            <p className="truncate text-sm font-medium text-orbit-ink">{m.title}</p>
                            <span className="text-xs text-orbit-muted">{meta?.label ?? m.material_type}</span>
                            {m.description && <p className="mt-1 line-clamp-2 text-xs text-orbit-muted">{m.description}</p>}
                          </div>
                        <div className="ml-auto flex items-center gap-1">
                          {url && (
                            <a href={url} target="_blank" rel="noreferrer"
                              className="ui-link inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs">
                              <ExternalLink className="w-3.5 h-3.5" /> Open
                            </a>
                          )}
                          <button onClick={() => void materialHook.remove(m.id)}
                            aria-label={`Delete ${m.title}`}
                            className="grid h-8 w-8 place-items-center rounded-lg text-orbit-muted transition-colors hover:bg-orbit-clay-bg hover:text-orbit-clay-ink">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </section>
      </div>

      {/* Modals */}
      {showCreateFolder && (
        <CreateFolderModal
          parentId={activeFolderId}
          onClose={() => setShowCreateFolder(false)}
          onCreate={async (name, parentId) => { await folderHook.create(name, parentId); }}
        />
      )}
      {showAddMaterial && activeFolderId && (
        <AddMaterialModal
          folderId={activeFolderId}
          onClose={() => setShowAddMaterial(false)}
          onAdd={materialHook.add}
        />
      )}
    </div>
  );
}
