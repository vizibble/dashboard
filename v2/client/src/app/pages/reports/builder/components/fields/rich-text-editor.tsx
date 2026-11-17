import {
  LinkBreakIcon,
  LinkSimpleIcon,
  ListBulletsIcon,
  ListNumbersIcon,
  TextBIcon,
  TextItalicIcon,
  TextUnderlineIcon,
  type Icon,
} from '@phosphor-icons/react';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { useState } from 'react';

import { Button } from '@/app/shared/components/ui/button';
import { Input } from '@/app/shared/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/app/shared/components/ui/popover';
import { cn } from '@/app/shared/utils/cn';

function ToolbarButton({
  label,
  icon: IconComponent,
  active,
  onClick,
}: {
  label: string;
  icon: Icon;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      aria-pressed={active}
      title={label}
      onClick={onClick}
      className={cn(active && 'bg-accent text-accent-foreground')}
    >
      <IconComponent />
    </Button>
  );
}

function LinkButton({ editor, active }: { editor: Editor; active: boolean }) {
  const [open, setOpen] = useState(false);

  const [url, setUrl] = useState('');

  const apply = () => {
    const href = url.trim();

    if (href) {
      editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
    }
    setOpen(false);
  };

  if (active) {
    return (
      <ToolbarButton
        label="Remove link"
        icon={LinkBreakIcon}
        active
        onClick={() => editor.chain().focus().extendMarkRange('link').unsetLink().run()}
      />
    );
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setUrl('');
      }}
    >
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Add link" title="Add link">
          <LinkSimpleIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72">
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            apply();
          }}
        >
          <Input
            aria-label="Link address"
            type="url"
            inputMode="url"
            placeholder="https://"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
          />
          <Button type="submit" size="sm">
            Add
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}

type RichTextEditorProps = {
  id: string;
  value: string;
  onChange: (html: string) => void;
  'aria-labelledby': string;
};

/** Paragraphs, emphasis, lists and links: the formatting every email client renders. */
export function RichTextEditor({ id, value, onChange, 'aria-labelledby': labelledBy }: RichTextEditorProps) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        strike: false,
        link: { openOnClick: false, protocols: ['https', 'http', 'mailto'] },
      }),
    ],
    content: value,
    editorProps: {
      attributes: {
        id,
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-labelledby': labelledBy,
        class:
          'prose-sm min-h-32 px-3 py-2 text-sm focus:outline-none [&_a]:text-primary [&_a]:underline [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5',
      },
    },
    onUpdate: ({ editor: current }) => onChange(current.getHTML()),
  });

  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: current?.isActive('bold') ?? false,
      italic: current?.isActive('italic') ?? false,
      underline: current?.isActive('underline') ?? false,
      bulletList: current?.isActive('bulletList') ?? false,
      orderedList: current?.isActive('orderedList') ?? false,
      link: current?.isActive('link') ?? false,
    }),
  });

  if (!editor || !state) {
    return null;
  }

  return (
    <div className="focus-within:ring-ring rounded-md border focus-within:ring-2">
      <div role="toolbar" aria-label="Formatting" className="flex flex-wrap gap-0.5 border-b p-1">
        <ToolbarButton
          label="Bold"
          icon={TextBIcon}
          active={state.bold}
          onClick={() => editor.chain().focus().toggleBold().run()}
        />
        <ToolbarButton
          label="Italic"
          icon={TextItalicIcon}
          active={state.italic}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        />
        <ToolbarButton
          label="Underline"
          icon={TextUnderlineIcon}
          active={state.underline}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        />
        <span aria-hidden="true" className="bg-border mx-1 w-px self-stretch" />
        <ToolbarButton
          label="Bulleted list"
          icon={ListBulletsIcon}
          active={state.bulletList}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        />
        <ToolbarButton
          label="Numbered list"
          icon={ListNumbersIcon}
          active={state.orderedList}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        />
        <span aria-hidden="true" className="bg-border mx-1 w-px self-stretch" />
        <LinkButton editor={editor} active={state.link} />
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
