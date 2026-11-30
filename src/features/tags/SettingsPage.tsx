import { useState } from 'react';
import { tagsOfKind, useCreateTag, useTags, useUpdateTag } from '../../data/tags';
import { TAG_KINDS, type Tag, type TagKind } from '../../data/types';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Input } from '../../ui/fields';
import { ErrorState, LoadingState, PageHeader } from '../../ui/states';

export function SettingsPage() {
  const tags = useTags();

  return (
    <>
      <PageHeader title="Settings" />
      <p className="mb-6 max-w-2xl text-muted">
        The preset lists used across the journal. Archiving hides a tag from pickers but keeps it on
        trades that already use it.
      </p>
      {tags.isPending ? (
        <LoadingState />
      ) : tags.isError ? (
        <ErrorState error={tags.error} onRetry={() => void tags.refetch()} />
      ) : (
        // Masonry columns: each card sits right under the one above it, whatever their heights.
        <div className="gap-4 lg:columns-2">
          {(Object.keys(TAG_KINDS) as TagKind[]).map((kind) => (
            <TagKindCard key={kind} kind={kind} tags={tagsOfKind(tags.data, kind, true)} />
          ))}
        </div>
      )}
    </>
  );
}

function TagKindCard({ kind, tags }: { kind: TagKind; tags: Tag[] }) {
  const create = useCreateTag();
  const [draft, setDraft] = useState('');
  const active = tags.filter((t) => !t.archived);
  const archived = tags.filter((t) => t.archived);

  async function add() {
    if (!draft.trim()) return;
    await create.mutateAsync({ kind, label: draft });
    setDraft('');
  }

  return (
    <Card className="mb-4 flex break-inside-avoid flex-col gap-3">
      <h2 className="font-semibold">{TAG_KINDS[kind]}</h2>
      <ul className="flex flex-col">
        {active.map((t) => (
          <TagRow key={t.id} tag={t} />
        ))}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Add a tag"
          aria-label={`New ${TAG_KINDS[kind]} tag`}
        />
        <Button type="submit" variant="secondary" disabled={!draft.trim() || create.isPending}>
          Add
        </Button>
      </form>
      {create.error && <p className="text-xs text-loss">{create.error.message}</p>}
      {archived.length > 0 && (
        <details className="text-muted">
          <summary className="cursor-pointer text-xs">Archived ({archived.length})</summary>
          <ul className="mt-2 flex flex-col">
            {archived.map((t) => (
              <TagRow key={t.id} tag={t} />
            ))}
          </ul>
        </details>
      )}
    </Card>
  );
}

function TagRow({ tag }: { tag: Tag }) {
  const update = useUpdateTag();
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(tag.label);

  async function save() {
    if (label.trim() && label.trim() !== tag.label) {
      await update.mutateAsync({ id: tag.id, label: label.trim() });
    }
    setEditing(false);
  }

  return (
    <li className="group flex items-center gap-2 border-b border-border/60 py-1.5 last:border-0">
      {editing ? (
        <Input
          value={label}
          autoFocus
          aria-label="Tag label"
          onChange={(e) => setLabel(e.target.value)}
          onBlur={() => void save()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void save();
            if (e.key === 'Escape') {
              setLabel(tag.label);
              setEditing(false);
            }
          }}
          className="h-8"
        />
      ) : (
        <span className="flex-1">{tag.label}</span>
      )}
      {!editing && (
        <div className="flex gap-1 opacity-100 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
          <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
            Rename
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => update.mutate({ id: tag.id, archived: !tag.archived })}
          >
            {tag.archived ? 'Restore' : 'Archive'}
          </Button>
        </div>
      )}
    </li>
  );
}
