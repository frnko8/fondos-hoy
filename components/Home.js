'use client';
import { useState } from 'react';
import FundsList from './FundsList';
import Forum from './Forum';

export default function Home() {
  // Borrador que la lista de fondos envía al foro ("Preguntar en el foro")
  const [draft, setDraft] = useState(null);

  function askAbout(fund) {
    setDraft({ cat: 'Dudas de postulación', title: `Sobre ${fund.t}: `, n: Date.now() });
  }

  return (
    <>
      <header className="top">
        <div className="wrap">
          <a className="logo" href="#fondos">Fondos Hoy</a>
          <nav className="nav" aria-label="Principal">
            <a href="#fondos">Fondos y becas</a>
            <a href="#foro">Foro</a>
          </nav>
        </div>
      </header>
      <FundsList onAsk={askAbout} />
      <Forum draft={draft} />
      <footer className="band" style={{ paddingBlock: 28, borderTop: '1px solid var(--line)' }}>
        <div className="wrap note" style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <span>Fondos Hoy</span>
          <span>Revisa siempre las bases oficiales antes de postular.</span>
        </div>
      </footer>
    </>
  );
}
