"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import StarterKit from "@tiptap/starter-kit";

export interface TipTapEditorHandle {
  /** Move focus into the editor. */
  focus: () => void;
  /** Underlying ProseMirror DOM container — useful for scrolling. */
  getDom: () => HTMLElement | null;
}

interface TipTapEditorProps {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  placeholder?: string;
  className?: string;
}

// We round-trip plain text through TipTap by splitting on \n and rebuilding
// a doc of <p> nodes (empty paragraphs preserve blank lines). `editor.getText`
// with `blockSeparator: "\n"` reverses this, so the parent's `currentResponse`
// state stays plain text exactly like the textarea-driven path.
function textToDoc(text: string): {
  type: "doc";
  content: Array<{
    type: "paragraph";
    content?: Array<{ type: "text"; text: string }>;
  }>;
} {
  const lines = text.split("\n");
  return {
    type: "doc",
    content: lines.map((line) =>
      line.length === 0
        ? { type: "paragraph" }
        : { type: "paragraph", content: [{ type: "text", text: line }] },
    ),
  };
}

// Subscribe to editor selection/transaction events so toolbar buttons can
// reflect active state (bold/italic/heading/etc.) at the current selection.
// `editor.isActive(...)` reads from the live editor state, so we just need
// to re-render whenever that state changes.
function useEditorSelectionTick(editor: Editor | null): void {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!editor) return;
    const bump = () => setTick((n) => (n + 1) % 1_000_000);
    editor.on("selectionUpdate", bump);
    editor.on("transaction", bump);
    return () => {
      editor.off("selectionUpdate", bump);
      editor.off("transaction", bump);
    };
  }, [editor]);
}

interface ToolbarButtonProps {
  onClick: () => void;
  active: boolean;
  label: string;
  children: ReactNode;
}

function ToolbarButton({ onClick, active, label, children }: ToolbarButtonProps) {
  return (
    <button
      type="button"
      onMouseDown={(e) => {
        // Prevent the editor losing its selection when the button is pressed.
        e.preventDefault();
      }}
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      className={`tiptap-bubble-btn inline-flex items-center justify-center min-w-7 h-7 px-2 rounded-md text-xs font-semibold leading-none transition-colors cursor-pointer select-none ${
        active
          ? "bg-white text-slate-900"
          : "text-slate-100 hover:bg-white/15"
      }`}
    >
      {children}
    </button>
  );
}

function BubbleMenuToolbar({ editor }: { editor: Editor }) {
  useEditorSelectionTick(editor);

  const toggleBold = useCallback(() => {
    editor.chain().focus().toggleBold().run();
  }, [editor]);
  const toggleItalic = useCallback(() => {
    editor.chain().focus().toggleItalic().run();
  }, [editor]);
  const toggleH2 = useCallback(() => {
    editor.chain().focus().toggleHeading({ level: 2 }).run();
  }, [editor]);
  const toggleBulletList = useCallback(() => {
    editor.chain().focus().toggleBulletList().run();
  }, [editor]);

  return (
    <div
      role="toolbar"
      aria-label="Text formatting"
      className="flex items-center gap-0.5 rounded-full bg-slate-900/95 dark:bg-slate-800/95 text-white shadow-lg shadow-black/20 ring-1 ring-white/10 backdrop-blur px-1 py-1"
    >
      <ToolbarButton
        onClick={toggleBold}
        active={editor.isActive("bold")}
        label="Bold"
      >
        <span className="font-bold">B</span>
      </ToolbarButton>
      <ToolbarButton
        onClick={toggleItalic}
        active={editor.isActive("italic")}
        label="Italic"
      >
        <span className="italic font-serif">I</span>
      </ToolbarButton>
      <ToolbarButton
        onClick={toggleH2}
        active={editor.isActive("heading", { level: 2 })}
        label="Heading 2"
      >
        H2
      </ToolbarButton>
      <ToolbarButton
        onClick={toggleBulletList}
        active={editor.isActive("bulletList")}
        label="Bullet list"
      >
        <span className="inline-flex items-center gap-1">
          <span aria-hidden>•</span>
          <span>List</span>
        </span>
      </ToolbarButton>
    </div>
  );
}

export const TipTapEditor = forwardRef<TipTapEditorHandle, TipTapEditorProps>(
  function TipTapEditor(
    { value, onChange, disabled, placeholder, className },
    ref,
  ) {
    // Keep a ref to the latest onChange so the TipTap onUpdate closure doesn't
    // need the editor to rebuild whenever the parent re-renders.
    const onChangeRef = useRef(onChange);
    useEffect(() => {
      onChangeRef.current = onChange;
    }, [onChange]);

    const [isEmpty, setIsEmpty] = useState(value.length === 0);

    const editor = useEditor({
      // Next.js + React 19 SSR: render on the client after mount to avoid
      // hydration mismatches.
      immediatelyRender: false,
      extensions: [StarterKit],
      editable: !disabled,
      content: textToDoc(value),
      editorProps: {
        attributes: {
          // Spell check is intentionally on (unlike the plain textarea).
          spellcheck: "true",
          class: "tiptap-writing-editor focus:outline-none",
          ...(placeholder ? { "data-placeholder": placeholder } : {}),
        },
      },
      onUpdate({ editor: ed }: { editor: Editor }) {
        const plain = ed.getText({ blockSeparator: "\n" });
        setIsEmpty(ed.isEmpty);
        if (plain !== value) {
          onChangeRef.current(plain);
        }
      },
    });

    // Keep editable in sync with disabled prop.
    useEffect(() => {
      if (!editor) return;
      if (editor.isEditable === disabled) {
        editor.setEditable(!disabled);
      }
    }, [editor, disabled]);

    // If the parent resets the value (e.g. switching tasks), push the new
    // content in without breaking the cursor on routine self-updates.
    useEffect(() => {
      if (!editor) return;
      const current = editor.getText({ blockSeparator: "\n" });
      if (current === value) {
        if (editor.isEmpty !== isEmpty) setIsEmpty(editor.isEmpty);
        return;
      }
      editor.commands.setContent(textToDoc(value), { emitUpdate: false });
      setIsEmpty(editor.isEmpty);
    }, [editor, value, isEmpty]);

    useImperativeHandle(
      ref,
      () => ({
        focus: () => {
          editor?.commands.focus();
        },
        getDom: () => (editor?.view?.dom as HTMLElement | undefined) ?? null,
      }),
      [editor],
    );

    return (
      <div
        className={`tiptap-writing-wrapper flex-1 w-full bg-card overflow-y-auto ${
          disabled ? "opacity-80 cursor-not-allowed" : ""
        } ${className ?? ""}`}
        data-empty={isEmpty ? "true" : "false"}
        data-placeholder={placeholder ?? ""}
      >
        <EditorContent editor={editor} className="h-full" />
        {editor && !disabled ? (
          <BubbleMenu
            editor={editor}
            shouldShow={({ editor: ed, from, to }) =>
              ed.isEditable && from !== to && !ed.state.selection.empty
            }
            options={{ placement: "top", offset: 8 }}
            className="tiptap-bubble-menu"
          >
            <BubbleMenuToolbar editor={editor} />
          </BubbleMenu>
        ) : null}
        {/* React 19 hoists styles with a `precedence` prop to <head> and
            dedupes by `href`, so this string is only injected once even
            though the component may mount multiple times. */}
        <style href="tiptap-writing-editor" precedence="default">{`
          .tiptap-writing-editor.ProseMirror {
            min-height: 100%;
            padding: 1.25rem 1.5rem;
            line-height: 1.85;
            outline: none;
            white-space: pre-wrap;
          }
          .tiptap-writing-editor.ProseMirror p {
            margin: 0;
          }
          .tiptap-writing-editor.ProseMirror p + p {
            margin-top: 0.25rem;
          }
          .tiptap-writing-editor.ProseMirror h1,
          .tiptap-writing-editor.ProseMirror h2,
          .tiptap-writing-editor.ProseMirror h3 {
            font-weight: 600;
            margin: 0.75em 0 0.25em;
          }
          .tiptap-writing-editor.ProseMirror h1 {
            font-size: 1.4em;
          }
          .tiptap-writing-editor.ProseMirror h2 {
            font-size: 1.2em;
          }
          .tiptap-writing-editor.ProseMirror h3 {
            font-size: 1.05em;
          }
          .tiptap-writing-editor.ProseMirror ul,
          .tiptap-writing-editor.ProseMirror ol {
            padding-left: 1.5rem;
            margin: 0.25rem 0;
          }
          .tiptap-writing-editor.ProseMirror blockquote {
            border-left: 3px solid var(--color-border, #e5e7eb);
            padding-left: 0.75rem;
            color: var(--color-muted-foreground, #6b7280);
            margin: 0.5rem 0;
          }
          .tiptap-writing-editor.ProseMirror code {
            background: rgba(0, 0, 0, 0.06);
            padding: 0 0.25rem;
            border-radius: 3px;
            font-size: 0.95em;
          }
          .tiptap-writing-editor.ProseMirror pre {
            background: rgba(0, 0, 0, 0.06);
            padding: 0.5rem 0.75rem;
            border-radius: 6px;
            overflow-x: auto;
            font-size: 0.95em;
          }
          /* Placeholder: overlay the wrapper itself when empty. The actual
             placeholder string is supplied via the wrapper's
             data-placeholder attribute (see render below). */
          .tiptap-writing-wrapper {
            position: relative;
          }
          /* The BubbleMenu plugin sets position/top/left/visibility inline.
             We just ensure it floats above the editor content and clears
             any accidental layout influence. */
          .tiptap-bubble-menu {
            z-index: 40;
            pointer-events: auto;
          }
          .tiptap-writing-wrapper[data-empty="true"]::before {
            content: attr(data-placeholder);
            position: absolute;
            top: 1.25rem;
            left: 1.5rem;
            color: rgba(100, 116, 139, 0.5);
            pointer-events: none;
            user-select: none;
            line-height: 1.85;
            white-space: pre-wrap;
          }
        `}</style>
      </div>
    );
  },
);
