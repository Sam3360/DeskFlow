import { useEffect, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import {
  Bold,
  CheckSquare,
  Code2,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Underline as UnderlineIcon,
  Unlink,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface RichTextEditorProps {
  noteId: string;
  initialContent: Record<string, unknown>;
  onChange: (content: Record<string, unknown>, plainText: string) => void;
}

export function RichTextEditor({
  noteId,
  initialContent,
  onChange,
}: RichTextEditorProps) {
  const [linkPopoverOpen, setLinkPopoverOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      TaskList,
      TaskItem.configure({ nested: true }),
      Link.configure({
        openOnClick: false,
        HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' },
      }),
      Placeholder.configure({
        placeholder: 'Start writing your note...',
      }),
    ],
    content: initialContent,
    onUpdate: ({ editor: ed }) => {
      onChange(ed.getJSON() as Record<string, unknown>, ed.getText());
    },
  });

  // Sync content only when switching to a different note ID
  useEffect(() => {
    if (!editor) return;
    editor.commands.setContent(initialContent, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noteId, editor]);

  if (!editor) return null;

  const toolbarButtons = [
    {
      label: 'Heading 1',
      icon: Heading1,
      active: editor.isActive('heading', { level: 1 }),
      action: () => editor.chain().focus().toggleHeading({ level: 1 }).run(),
    },
    {
      label: 'Heading 2',
      icon: Heading2,
      active: editor.isActive('heading', { level: 2 }),
      action: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      label: 'Heading 3',
      icon: Heading3,
      active: editor.isActive('heading', { level: 3 }),
      action: () => editor.chain().focus().toggleHeading({ level: 3 }).run(),
    },
    {
      label: 'Bold',
      icon: Bold,
      active: editor.isActive('bold'),
      action: () => editor.chain().focus().toggleBold().run(),
    },
    {
      label: 'Italic',
      icon: Italic,
      active: editor.isActive('italic'),
      action: () => editor.chain().focus().toggleItalic().run(),
    },
    {
      label: 'Underline',
      icon: UnderlineIcon,
      active: editor.isActive('underline'),
      action: () => editor.chain().focus().toggleUnderline().run(),
    },
    {
      label: 'Bullet list',
      icon: List,
      active: editor.isActive('bulletList'),
      action: () => editor.chain().focus().toggleBulletList().run(),
    },
    {
      label: 'Numbered list',
      icon: ListOrdered,
      active: editor.isActive('orderedList'),
      action: () => editor.chain().focus().toggleOrderedList().run(),
    },
    {
      label: 'Checklist',
      icon: CheckSquare,
      active: editor.isActive('taskList'),
      action: () => editor.chain().focus().toggleTaskList().run(),
    },
    {
      label: 'Code block',
      icon: Code2,
      active: editor.isActive('codeBlock'),
      action: () => editor.chain().focus().toggleCodeBlock().run(),
    },
  ];

  const openLinkInput = () => {
    const currentHref = editor.getAttributes('link').href as string | undefined;
    setLinkUrl(currentHref ?? 'https://');
    setLinkPopoverOpen((v) => !v);
  };

  const applyLink = () => {
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
    } else {
      const safeHref = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      editor.chain().focus().extendMarkRange('link').setLink({ href: safeHref }).run();
    }
    setLinkPopoverOpen(false);
  };

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Formatting Toolbar */}
      <div className="flex flex-wrap items-center gap-1 px-3 py-2 border-b border-border bg-elevated/40 relative">
        {toolbarButtons.map(({ label, icon: Icon, active, action }) => (
          <button
            key={label}
            type="button"
            onClick={action}
            title={label}
            aria-label={label}
            aria-pressed={active}
            className={`p-1.5 rounded-md transition-colors ${
              active
                ? 'bg-accent-soft text-accent'
                : 'text-text-secondary hover:text-text-primary hover:bg-hover'
            }`}
          >
            <Icon className="w-4 h-4" />
          </button>
        ))}

        <div className="w-px h-4 bg-border mx-1" />

        <button
          type="button"
          onClick={openLinkInput}
          title="Insert or edit link"
          aria-label="Insert or edit link"
          aria-pressed={editor.isActive('link')}
          className={`p-1.5 rounded-md transition-colors ${
            editor.isActive('link')
              ? 'bg-accent-soft text-accent'
              : 'text-text-secondary hover:text-text-primary hover:bg-hover'
          }`}
        >
          <Link2 className="w-4 h-4" />
        </button>

        {editor.isActive('link') && (
          <button
            type="button"
            onClick={() => editor.chain().focus().unsetLink().run()}
            title="Remove link"
            aria-label="Remove link"
            className="p-1.5 rounded-md text-text-secondary hover:text-rose-400 hover:bg-hover"
          >
            <Unlink className="w-4 h-4" />
          </button>
        )}

        {linkPopoverOpen && (
          <div className="absolute left-3 top-full mt-1 z-20 flex items-center gap-2 p-2 rounded-lg bg-elevated border border-border-strong shadow-df-md">
            <input
              type="url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  applyLink();
                } else if (e.key === 'Escape') {
                  setLinkPopoverOpen(false);
                }
              }}
              placeholder="https://example.com"
              className="h-7 w-56 px-2.5 rounded bg-surface border border-border text-xs text-text-primary focus:border-accent focus:outline-none"
            />
            <Button size="sm" variant="primary" onClick={applyLink}>
              Apply
            </Button>
          </div>
        )}
      </div>

      {/* Editor Surface */}
      <div className="flex-1 overflow-y-auto px-5 py-4 deskflow-editor">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
