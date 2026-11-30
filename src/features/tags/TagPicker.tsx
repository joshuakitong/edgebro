import { useState, type KeyboardEvent } from 'react';
import { tagsOfKind, useCreateTag, useTags } from '../../data/tags';
import type { TagKind } from '../../data/types';
import { Chip, type ChipTone } from '../../ui/Chip';

export function TagPicker({
  kind,
  selected,
  onChange,
  tone = 'accent',
  allowAdd = true,
  single = false,
  label,
}: {
  kind: TagKind;
  selected: string[];
  onChange: (ids: string[]) => void;
  tone?: ChipTone;
  allowAdd?: boolean;
  single?: boolean;
  label?: string;
}) {
  const tags = useTags();
  const create = useCreateTag();
  const [draft, setDraft] = useState('');
  const all = tagsOfKind(tags.data, kind, true);
  const visible = all.filter((t) => !t.archived || selected.includes(t.id));

  function toggle(id: string) {
    if (single) onChange(selected.includes(id) ? [] : [id]);
    else onChange(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id]);
  }

  async function add(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const label = draft.trim();
    if (!label) return;
    const existing = all.find((t) => t.label.toLowerCase() === label.toLowerCase());
    const tag = existing ?? (await create.mutateAsync({ kind, label }));
    if (!selected.includes(tag.id)) onChange(single ? [tag.id] : [...selected, tag.id]);
    setDraft('');
  }

  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5">
      {visible.map((t) => (
        <Chip
          key={t.id}
          tone={tone}
          selected={selected.includes(t.id)}
          onClick={() => toggle(t.id)}
        >
          {t.label}
        </Chip>
      ))}
      {allowAdd && (
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => void add(e)}
          placeholder="+ Add"
          aria-label={`Add ${label ?? 'tag'}`}
          className="h-7 w-24 rounded-full border border-dashed border-border bg-transparent px-3 text-xs text-text placeholder:text-muted focus:w-36 focus:border-accent focus:outline-none"
        />
      )}
    </div>
  );
}
