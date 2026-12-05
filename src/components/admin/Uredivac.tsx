"use client";

import { Node, mergeAttributes } from "@tiptap/core";
import Image from "@tiptap/extension-image";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef, useState } from "react";
import { posaljiSlikuClanka, sb } from "@/lib/admin";
import { urlSlike } from "@/lib/zajednicko";

/** Kartica "Pogledaj galeriju" unutar teksta. U HTML-u: <a class="galerija-kartica" data-galerija href="/galerija/slug">. */
const GalerijaCvor = Node.create({
  name: "galerija",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      id: { default: null, parseHTML: (el) => el.getAttribute("data-galerija") },
      slug: { default: "", parseHTML: (el) => (el.getAttribute("href") ?? "").replace(/^.*\/galerija\//, "") },
      naziv: { default: "", parseHTML: (el) => el.textContent },
    };
  },
  parseHTML() {
    return [{ tag: "a[data-galerija]", priority: 100 }];
  },
  renderHTML({ node }) {
    return [
      "a",
      mergeAttributes({ class: "galerija-kartica", "data-galerija": node.attrs.id, href: `/galerija/${node.attrs.slug}` }),
      `${node.attrs.naziv}`,
    ];
  },
  addNodeView() {
    return ({ node, getPos, editor }) => {
      const dom = document.createElement("div");
      dom.className = "galerija-u-tekstu";
      dom.contentEditable = "false";
      const tekst = document.createElement("span");
      tekst.textContent = `🖼️ Galerija: ${node.attrs.naziv}`;
      const makni = document.createElement("button");
      makni.type = "button";
      makni.textContent = "✕ Makni";
      makni.onclick = () => {
        const pos = typeof getPos === "function" ? getPos() : undefined;
        if (pos !== undefined)
          editor
            .chain()
            .focus()
            .deleteRange({ from: pos, to: pos + node.nodeSize })
            .run();
      };
      dom.append(tekst, makni);
      return { dom };
    };
  },
});

type GalerijaIzbor = { id: string; slug: string; naziv_hr: string; naslovna_mala: string | null; broj: number };

export function Uredivac({
  clanakId,
  pocetno,
  promjena,
}: {
  clanakId: string;
  pocetno: string;
  promjena: (html: string) => void;
}) {
  const [birajGaleriju, setBirajGaleriju] = useState(false);
  const [saljeSliku, setSaljeSliku] = useState("");
  const datoteka = useRef<HTMLInputElement>(null);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, link: false, code: false, codeBlock: false }),
      Image,
      GalerijaCvor,
    ],
    content: pocetno,
    onUpdate: ({ editor }) => promjena(editor.getHTML()),
  });

  const aktivno = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e?.isActive("bold") ?? false,
      italic: e?.isActive("italic") ?? false,
      h2: e?.isActive("heading", { level: 2 }) ?? false,
      lista: e?.isActive("bulletList") ?? false,
    }),
  });

  async function umetniSliku(f: File) {
    if (!editor) return;
    setSaljeSliku("Učitavam sliku…");
    try {
      const url = await posaljiSlikuClanka(clanakId, f);
      editor.chain().focus().setImage({ src: url }).run();
      setSaljeSliku("");
    } catch (e) {
      setSaljeSliku(e instanceof Error ? e.message : "Slika nije učitana");
    }
  }

  if (!editor) return <div className="uredivac-okvir">Učitavanje…</div>;

  return (
    <div className="uredivac-okvir">
      <div className="alatna-traka">
        <button
          type="button"
          className={aktivno?.bold ? "aktivan" : ""}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <b>B</b> Podebljano
        </button>
        <button
          type="button"
          className={aktivno?.italic ? "aktivan" : ""}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <i>I</i> Koso
        </button>
        <button
          type="button"
          className={aktivno?.h2 ? "aktivan" : ""}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          Podnaslov
        </button>
        <button
          type="button"
          className={aktivno?.lista ? "aktivan" : ""}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          • Popis
        </button>
        <button type="button" className="istaknut" onClick={() => datoteka.current?.click()}>
          📷 Umetni sliku
        </button>
        <button type="button" className="istaknut" onClick={() => setBirajGaleriju(true)}>
          🖼️ Umetni galeriju
        </button>
        <button type="button" onClick={() => editor.chain().focus().undo().run()}>
          ↶ Poništi
        </button>
        <input
          ref={datoteka}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void umetniSliku(f);
            e.target.value = "";
          }}
        />
      </div>
      {saljeSliku && <div className="obavijest">{saljeSliku}</div>}
      <EditorContent editor={editor} className="uredivac" />

      {birajGaleriju && (
        <BiracGalerije
          zatvori={() => setBirajGaleriju(false)}
          odaberi={(g) => {
            editor
              .chain()
              .focus()
              .insertContent({ type: "galerija", attrs: { id: g.id, slug: g.slug, naziv: g.naziv_hr } })
              .run();
            setBirajGaleriju(false);
          }}
        />
      )}
    </div>
  );
}

function BiracGalerije({ zatvori, odaberi }: { zatvori: () => void; odaberi: (g: GalerijaIzbor) => void }) {
  const [galerije, setGalerije] = useState<GalerijaIzbor[] | null>(null);
  useEffect(() => {
    sb()
      .from("galerije_pregled")
      .select("id, slug, naziv_hr, naslovna_mala, broj")
      .is("izbrisano_at", null)
      .order("redoslijed")
      .then(({ data }) => setGalerije(data ?? []));
  }, []);

  return (
    <div className="prozor-pozadina" onClick={(e) => e.target === e.currentTarget && zatvori()}>
      <div className="prozor">
        <h2>Koju galeriju želite umetnuti?</h2>
        {galerije === null && <p>Učitavanje…</p>}
        {galerije?.length === 0 && <p>Još nemate nijednu galeriju. Prvo napravite galeriju na početnom ekranu.</p>}
        <div className="popis-galerija">
          {galerije?.map((g) => (
            <button key={g.id} className="izbor-galerije" onClick={() => odaberi(g)}>
              {g.naslovna_mala ? <img src={urlSlike(g.naslovna_mala)} alt="" /> : <span className="bez-slike">🖼️</span>}
              <span>
                <strong>{g.naziv_hr}</strong>
                <br />
                {g.broj} slika
              </span>
            </button>
          ))}
        </div>
        <button className="gumb" onClick={zatvori}>
          Odustani
        </button>
      </div>
    </div>
  );
}
