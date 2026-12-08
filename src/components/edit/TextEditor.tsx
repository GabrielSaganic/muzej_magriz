"use client";

import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";

/** The page text, edited in place with a few big, labelled buttons. */
export function TextEditor({
  initialHtml,
  onChange,
}: {
  initialHtml: string;
  onChange: (html: string) => void;
}) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        code: false,
        codeBlock: false,
        link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
      }),
      Placeholder.configure({ placeholder: "Ovdje pišite tekst stranice…" }),
    ],
    content: initialHtml,
    onUpdate: ({ editor }) => onChange(editor.isEmpty ? "" : editor.getHTML()),
  });

  const active = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e?.isActive("bold") ?? false,
      italic: e?.isActive("italic") ?? false,
      heading: e?.isActive("heading", { level: 2 }) ?? false,
      bulletList: e?.isActive("bulletList") ?? false,
    }),
  });

  if (!editor) return <div className="text-editor">Učitavanje…</div>;

  return (
    <div className="text-editor">
      <div className="toolbar">
        <button type="button" className={active?.bold ? "on" : ""} onClick={() => editor.chain().focus().toggleBold().run()}>
          <b>B</b> Podebljano
        </button>
        <button
          type="button"
          className={active?.italic ? "on" : ""}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <i>I</i> Koso
        </button>
        <button
          type="button"
          className={active?.heading ? "on" : ""}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          Podnaslov
        </button>
        <button
          type="button"
          className={active?.bulletList ? "on" : ""}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          • Popis
        </button>
        <button type="button" onClick={() => editor.chain().focus().undo().run()}>
          ↶ Poništi
        </button>
      </div>
      <EditorContent editor={editor} className="text-editor-body page-body" />

    </div>
  );
}
