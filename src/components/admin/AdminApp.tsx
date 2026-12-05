"use client";

import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { sb } from "@/lib/admin";
import { Prijava } from "./Prijava";
import { Pocetna } from "./Pocetna";
import { ClanciPopis, ClanakUredi, NoviClanak } from "./Clanci";
import { GalerijePopis, GalerijaUredi, NovaGalerija } from "./Galerije";
import { Kos } from "./Kos";

/** Jednostavno usmjeravanje preko # u adresi, da gumb "natrag" u pregledniku radi. */
function useRuta(): string[] {
  const [hash, setHash] = useState("");
  useEffect(() => {
    const promjena = () => {
      setHash(window.location.hash);
      window.scrollTo(0, 0);
    };
    promjena();
    window.addEventListener("hashchange", promjena);
    return () => window.removeEventListener("hashchange", promjena);
  }, []);
  return hash.replace(/^#\/?/, "").split("/").filter(Boolean);
}

export function AdminApp() {
  const [sesija, setSesija] = useState<Session | null | undefined>(undefined);
  const [urednik, setUrednik] = useState<boolean | undefined>(undefined);
  const ruta = useRuta();

  useEffect(() => {
    sb()
      .auth.getSession()
      .then(({ data }) => setSesija(data.session));
    const { data } = sb().auth.onAuthStateChange((_e, s) => setSesija(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!sesija) return;
    sb()
      .rpc("je_urednik")
      .then(({ data }) => setUrednik(Boolean(data)));
  }, [sesija]);

  if (sesija === undefined)
    return (
      <div className="okvir">
        <p className="velik-tekst">Učitavanje…</p>
      </div>
    );
  if (!sesija) return <Prijava />;
  if (urednik === undefined)
    return (
      <div className="okvir">
        <p className="velik-tekst">Učitavanje…</p>
      </div>
    );
  if (!urednik) {
    return (
      <div className="okvir">
        <h1>Nemate pravo uređivanja</h1>
        <p className="velik-tekst">Ovaj račun ({sesija.user.email}) nije upisan kao urednik.</p>
        <button className="gumb" onClick={() => sb().auth.signOut()}>
          Odjava
        </button>
      </div>
    );
  }

  const [ekran, id] = ruta;
  let sadrzaj;
  switch (ekran) {
    case "clanci":
      sadrzaj = <ClanciPopis />;
      break;
    case "novi-clanak":
      sadrzaj = <NoviClanak />;
      break;
    case "clanak":
      sadrzaj = <ClanakUredi key={id} id={id} />;
      break;
    case "galerije":
      sadrzaj = <GalerijePopis />;
      break;
    case "nova-galerija":
      sadrzaj = <NovaGalerija />;
      break;
    case "galerija":
      sadrzaj = <GalerijaUredi key={id} id={id} />;
      break;
    case "kos":
      sadrzaj = <Kos />;
      break;
    default:
      sadrzaj = <Pocetna email={sesija.user.email ?? ""} />;
  }
  return <div className="okvir">{sadrzaj}</div>;
}
