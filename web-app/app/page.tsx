'use client';

import React, { useEffect, useState, useRef } from 'react';
import { getSupabase } from '@/lib/supabase';
import { RealtimeChannel } from '@supabase/supabase-js';

interface Champion {
  id: string;
  key: number;
  name: string;
  title: string;
  iconUrl: string;
}

interface RunePageOption {
  index: number;
  name: string;
  primaryStyleId: number;
  subStyleId: number;
}

interface GameState {
  online: boolean;
  lolRunning: boolean;
  summoner?: {
    displayName: string;
    tagLine?: string;
    summonerLevel: number;
  } | null;
  phase: string;
  readyCheck?: {
    state: string;
    timer: number;
    playerResponse: string;
  } | null;
  matchmakingSearch?: {
    timeInQueue?: number;
    estimatedQueueTime?: number;
    searchState?: string;
  } | null;
  champSelect?: {
    localPlayerCellId: number;
    isMyTurn: boolean;
    isMyBanTurn?: boolean;
    hasSession: boolean;
  } | null;
  timestamp: number;
}

const FALLBACK_CHAMPIONS: Champion[] = [
  { id: 'Aatrox', key: 266, name: 'Aatrox', title: 'la Espada de los Oscuros', iconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.23.1/img/champion/Aatrox.png' },
  { id: 'Ahri', key: 103, name: 'Ahri', title: 'la Mujer Zorro de Nueve Colas', iconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.23.1/img/champion/Ahri.png' },
  { id: 'Akali', key: 84, name: 'Akali', title: 'la Asesina Furtiva', iconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.23.1/img/champion/Akali.png' },
  { id: 'Caitlyn', key: 51, name: 'Caitlyn', title: 'la Sheriff de Piltover', iconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.23.1/img/champion/Caitlyn.png' },
  { id: 'Darius', key: 122, name: 'Darius', title: 'la Mano de Noxus', iconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.23.1/img/champion/Darius.png' },
  { id: 'Ezreal', key: 81, name: 'Ezreal', title: 'el Explorador Pródigo', iconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.23.1/img/champion/Ezreal.png' },
  { id: 'Garen', key: 86, name: 'Garen', title: 'el Poder de Demacia', iconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.23.1/img/champion/Garen.png' },
  { id: 'Jinx', key: 222, name: 'Jinx', title: 'la Bala Perdida', iconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.23.1/img/champion/Jinx.png' },
  { id: 'Kaisa', key: 145, name: "Kai'Sa", title: 'la Hija del Vacío', iconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.23.1/img/champion/Kaisa.png' },
  { id: 'LeeSin', key: 64, name: 'Lee Sin', title: 'el Monje Ciego', iconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.23.1/img/champion/LeeSin.png' },
  { id: 'Lux', key: 99, name: 'Lux', title: 'la Dama Luminosa', iconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.23.1/img/champion/Lux.png' },
  { id: 'MissFortune', key: 21, name: 'Miss Fortune', title: 'la Cazarrecompensas', iconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.23.1/img/champion/MissFortune.png' },
  { id: 'Morgana', key: 25, name: 'Morgana', title: 'la Caída', iconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.23.1/img/champion/Morgana.png' },
  { id: 'Thresh', key: 412, name: 'Thresh', title: 'el Carcelero de las Cadenas', iconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.23.1/img/champion/Thresh.png' },
  { id: 'Yasuo', key: 157, name: 'Yasuo', title: 'el Imperdonable', iconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.23.1/img/champion/Yasuo.png' },
  { id: 'Yone', key: 777, name: 'Yone', title: 'el Inolvidado', iconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.23.1/img/champion/Yone.png' },
  { id: 'Zed', key: 238, name: 'Zed', title: 'el Maestro de las Sombras', iconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.23.1/img/champion/Zed.png' },
];

export default function HomePage() {
  const [champions, setChampions] = useState<Champion[]>(FALLBACK_CHAMPIONS);
  const [selectedChampionId, setSelectedChampionId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusBanner, setStatusBanner] = useState<{ text: string; type: 'info' | 'success' | 'error' | 'warning' } | null>(null);
  const [channelStatus, setChannelStatus] = useState<'DISCONNECTED' | 'CONNECTING' | 'CONNECTED'>('CONNECTING');
  const [roomCode, setRoomCode] = useState<string>('');
  const [gameState, setGameState] = useState<GameState>({
    online: false,
    lolRunning: false,
    phase: 'None',
    timestamp: 0,
  });

  const [activeView, setActiveView] = useState<'lobby' | 'champSelect'>('lobby');
  const [isAccepting, setIsAccepting] = useState(false);
  const [isActing, setIsActing] = useState(false);
  const [queueSeconds, setQueueSeconds] = useState(0);

  // Runas recomendadas (3 opciones)
  const [showRunes, setShowRunes] = useState(false);
  const [runeOptions, setRuneOptions] = useState<RunePageOption[]>([]);
  const [loadingRunes, setLoadingRunes] = useState(false);

  // PWA (Instalar como App en celular)
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [showIosModal, setShowIosModal] = useState(false);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const lastStateTime = useRef<number>(0);
  const prevPhase = useRef<string>('None');

  // Registrar Service Worker y detector de PWA
  useEffect(() => {
    if (typeof window !== 'undefined') {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
      }
      if (window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone) {
        setIsStandalone(true);
      }
      const beforeInstallHandler = (e: any) => {
        e.preventDefault();
        setDeferredPrompt(e);
      };
      window.addEventListener('beforeinstallprompt', beforeInstallHandler);
      window.addEventListener('appinstalled', () => {
        setIsStandalone(true);
        setDeferredPrompt(null);
      });
      return () => {
        window.removeEventListener('beforeinstallprompt', beforeInstallHandler);
      };
    }
  }, []);

  const handleInstallApp = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice && choice.outcome === 'accepted') {
        setIsStandalone(true);
      }
      setDeferredPrompt(null);
    } else {
      const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent);
      if (isIos) {
        setShowIosModal(true);
      } else {
        alert('Para instalar:\n1. Toca los tres puntos (⋮) en tu navegador\n2. Elige "Instalar aplicación" o "Agregar a la pantalla principal"');
      }
    }
  };

  // 1. Vinculación silenciosa automática mediante QR (?pair=TOKEN) o memoria guardada
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const pairParam = urlParams.get('pair') || urlParams.get('token') || urlParams.get('room');

      if (pairParam) {
        const cleanToken = pairParam.trim().toLowerCase();
        setRoomCode(cleanToken);
        localStorage.setItem('lol_remote_room', cleanToken);
        window.history.replaceState({}, '', window.location.pathname);
        setStatusBanner({ text: '🎉 ¡PC Vinculada con éxito!', type: 'success' });
      } else {
        const saved = localStorage.getItem('lol_remote_room') || '';
        setRoomCode(saved);
      }
    }
  }, []);

  // 2. Cargar campeones de Riot Data Dragon
  useEffect(() => {
    async function loadChampions() {
      try {
        const verRes = await fetch('https://ddragon.leagueoflegends.com/api/versions.json');
        const versions = await verRes.json();
        const latestVer = versions[0] || '14.23.1';

        const champRes = await fetch(`https://ddragon.leagueoflegends.com/cdn/${latestVer}/data/es_ES/champion.json`);
        const champData = await champRes.json();

        const list: Champion[] = Object.values(champData.data).map((c: any) => ({
          id: c.id,
          key: Number(c.key),
          name: c.name,
          title: c.title,
          iconUrl: `https://ddragon.leagueoflegends.com/cdn/${latestVer}/img/champion/${c.image.full}`,
        }));

        list.sort((a, b) => a.name.localeCompare(b.name));
        setChampions(list);
      } catch (err) {
        console.warn('Usando lista de campeones offline:', err);
      }
    }
    loadChampions();
  }, []);

  // 3. Conexión a Supabase Realtime
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) {
      setChannelStatus('DISCONNECTED');
      return;
    }

    const defaultChannel = process.env.NEXT_PUBLIC_SUPABASE_CHANNEL || 'lol-commands';
    const channelName = roomCode.trim() ? `lol-commands-${roomCode.trim().toLowerCase()}` : defaultChannel;

    const channel = supabase.channel(channelName, {
      config: { broadcast: { ack: true, self: true } },
    });

    channel.on('broadcast', { event: 'GAME_STATE' }, (payload: any) => {
      const state: GameState = payload.payload || payload;
      lastStateTime.current = Date.now();
      setGameState(state);

      if (state.phase === 'ReadyCheck' && prevPhase.current !== 'ReadyCheck') {
        if (typeof window !== 'undefined' && 'vibrate' in navigator) {
          try {
            navigator.vibrate([400, 200, 400]);
          } catch {}
        }
      }

      // Transición automática de pantallas según fase del juego
      if (state.phase === 'ChampSelect' && prevPhase.current !== 'ChampSelect') {
        setActiveView('champSelect');
      } else if (state.phase !== 'ChampSelect' && prevPhase.current === 'ChampSelect') {
        setActiveView('lobby');
        setShowRunes(false);
        setRuneOptions([]);
      }

      if (state.phase === 'Matchmaking' && typeof state.matchmakingSearch?.timeInQueue === 'number') {
        setQueueSeconds(Math.floor(state.matchmakingSearch.timeInQueue));
      } else if (state.phase !== 'Matchmaking') {
        setQueueSeconds(0);
      }

      prevPhase.current = state.phase;
    });

    channel.on('broadcast', { event: 'ACTION_RESULT' }, (payload: any) => {
      const res = payload.payload || payload;
      setStatusBanner({
        text: res.message || (res.success ? 'Acción completada con éxito' : 'No se pudo completar la acción'),
        type: res.success ? 'success' : 'error',
      });
    });

    channel.on('broadcast', { event: 'RECOMMENDED_RUNES' }, (payload: any) => {
      const res = payload.payload || payload;
      setLoadingRunes(false);
      if (Array.isArray(res.pages)) {
        setRuneOptions(res.pages);
      }
    });

    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        setChannelStatus('CONNECTED');
        channel.send({
          type: 'broadcast',
          event: 'PING_STATE',
          payload: { req: Date.now() },
        });
      } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR') {
        setChannelStatus('DISCONNECTED');
      } else {
        setChannelStatus('CONNECTING');
      }
    });

    channelRef.current = channel;

    const watchdog = setInterval(() => {
      if (Date.now() - lastStateTime.current > 4000) {
        setGameState((prev) => (prev.online ? { ...prev, online: false } : prev));
      }
    }, 2000);

    return () => {
      clearInterval(watchdog);
      supabase.removeChannel(channel);
    };
  }, [roomCode]);

  const filteredChampions = champions.filter((c) =>
    c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.id.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const selectedChamp = selectedChampionId
    ? champions.find((c) => Number(c.key) === Number(selectedChampionId)) || null
    : null;

  const isReadyCheck = gameState.phase === 'ReadyCheck';
  const hasAccepted = gameState.readyCheck?.playerResponse === 'Accepted';
  const isChampSelect = gameState.phase === 'ChampSelect';
  const isMyBanTurn = Boolean(gameState.champSelect?.isMyBanTurn);
  const isMyPickTurn = Boolean(gameState.champSelect?.isMyTurn);

  // Contador de cola en tiempo real cada segundo
  useEffect(() => {
    if (gameState.phase !== 'Matchmaking') return;
    const interval = setInterval(() => {
      setQueueSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [gameState.phase]);

  const formatQueueTime = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // Iniciar búsqueda de partida desde el celular
  const handleStartQueue = async () => {
    if (!channelRef.current || channelStatus !== 'CONNECTED' || !gameState.online) return;
    setStatusBanner({ text: 'Iniciando búsqueda de partida...', type: 'info' });
    try {
      await channelRef.current.send({
        type: 'broadcast',
        event: 'START_QUEUE',
        payload: { timestamp: Date.now() },
      });
    } catch {}
  };

  // Cancelar búsqueda de partida desde el celular
  const handleCancelQueue = async () => {
    if (!channelRef.current || channelStatus !== 'CONNECTED' || !gameState.online) return;
    try {
      await channelRef.current.send({
        type: 'broadcast',
        event: 'CANCEL_QUEUE',
        payload: { timestamp: Date.now() },
      });
    } catch {}
  };

  // Enviar orden de Aceptar Partida
  const handleAcceptMatch = async () => {
    if (!channelRef.current || channelStatus !== 'CONNECTED') {
      setStatusBanner({ text: 'Sin conexión a Supabase', type: 'error' });
      return;
    }
    if (!gameState.online) {
      setStatusBanner({ text: 'El programa en tu PC no está abierto', type: 'error' });
      return;
    }

    setIsAccepting(true);
    setStatusBanner({ text: 'Aceptando partida en PC...', type: 'info' });

    try {
      await channelRef.current.send({
        type: 'broadcast',
        event: 'ACCEPT_MATCH',
        payload: { timestamp: Date.now() },
      });
    } catch (err: any) {
      setStatusBanner({ text: `Error: ${err?.message || err}`, type: 'error' });
    } finally {
      setTimeout(() => setIsAccepting(false), 600);
    }
  };

  // Seleccionar (Hover) o Doble-Toque para Fijar/Banear
  const handleSelectChampion = async (champ: Champion) => {
    if (selectedChampionId === champ.key) {
      handlePrimaryChampAction();
      return;
    }

    setSelectedChampionId(champ.key);
    setShowRunes(false);
    setRuneOptions([]);

    if (channelRef.current && channelStatus === 'CONNECTED' && gameState.online && !isMyBanTurn) {
      try {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'HOVER_CHAMPION',
          payload: {
            championId: champ.key,
            championName: champ.name,
            timestamp: Date.now(),
          },
        });
      } catch {}
    }
  };

  // Acción principal: Banear si es turno de ban, o Fijar si es pick
  const handlePrimaryChampAction = async () => {
    if (!selectedChamp) return;
    if (!channelRef.current || channelStatus !== 'CONNECTED') {
      setStatusBanner({ text: 'Sin conexión a Supabase', type: 'error' });
      return;
    }
    if (!gameState.online) {
      setStatusBanner({ text: 'El programa en tu PC no está abierto', type: 'error' });
      return;
    }

    setIsActing(true);
    const eventName = isMyBanTurn ? 'BAN_CHAMPION' : 'LOCK_CHAMPION';
    setStatusBanner({
      text: isMyBanTurn ? `Baneando a ${selectedChamp.name}...` : `Fijando a ${selectedChamp.name}...`,
      type: 'info',
    });

    try {
      await channelRef.current.send({
        type: 'broadcast',
        event: eventName,
        payload: {
          championId: selectedChamp.key,
          championName: selectedChamp.name,
          timestamp: Date.now(),
        },
      });
    } catch (err: any) {
      setStatusBanner({ text: `Error: ${err?.message || err}`, type: 'error' });
    } finally {
      setTimeout(() => setIsActing(false), 800);
    }
  };

  // Solicitar las 3 runas recomendadas de Riot
  const handleOpenRunes = async () => {
    if (!selectedChamp) return;
    if (showRunes) {
      setShowRunes(false);
      return;
    }

    setShowRunes(true);
    setLoadingRunes(true);
    setRuneOptions([]);

    if (channelRef.current && channelStatus === 'CONNECTED' && gameState.online) {
      try {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'GET_RECOMMENDED_RUNES',
          payload: { championId: selectedChamp.key },
        });
      } catch {
        setLoadingRunes(false);
      }
    } else {
      setLoadingRunes(false);
    }
  };

  // Aplicar una de las 3 páginas de runas
  const handleApplyRune = async (pageIndex: number) => {
    if (!selectedChamp || !channelRef.current || !gameState.online) return;
    setStatusBanner({ text: 'Aplicando página de runas...', type: 'info' });
    try {
      await channelRef.current.send({
        type: 'broadcast',
        event: 'APPLY_RUNE_PAGE',
        payload: {
          championId: selectedChamp.key,
          pageIndex,
        },
      });
      setShowRunes(false);
    } catch {}
  };

  const getPhaseLabel = () => {
    if (!gameState.online) return 'PC Desconectada';
    if (!gameState.lolRunning) return 'LoL Cerrado';
    switch (gameState.phase) {
      case 'None': return 'En Menú Principal';
      case 'Lobby': return 'En Sala / Lobby';
      case 'Matchmaking': return 'Buscando Partida...';
      case 'ReadyCheck': return '¡PARTIDA ENCONTRADA!';
      case 'ChampSelect': return 'En Selección de Campeón';
      case 'InProgress': return 'Partida en Curso';
      default: return 'Conectado';
    }
  };

  return (
    <main style={{
      width: '100%',
      maxWidth: '460px',
      minHeight: '100vh',
      padding: '18px 18px 28px',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      background: 'radial-gradient(circle at 50% 28%, rgba(10, 200, 185, 0.16) 0%, rgba(11, 22, 42, 0.0) 65%)',
    }}>
      {/* HEADER MINIMALISTA SIN CAJAS */}
      <header style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '6px 2px',
      }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '1.2rem' }}>⚡</span>
            <span style={{
              fontSize: '1.3rem',
              fontWeight: 900,
              letterSpacing: '2px',
              background: 'linear-gradient(135deg, #f0e6d2 0%, #c8aa6e 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              textTransform: 'uppercase',
            }}>
              LoL Remote
            </span>
          </div>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '2px', fontWeight: 500 }}>
            {gameState.summoner?.displayName
              ? `${gameState.summoner.displayName}#${gameState.summoner.tagLine || 'LAS'}`
              : 'Control Remoto'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {!isStandalone && (
            <button
              onClick={handleInstallApp}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '6px 10px',
                borderRadius: '20px',
                backgroundColor: 'rgba(200, 170, 110, 0.12)',
                border: '1px solid rgba(200, 170, 110, 0.5)',
                color: 'var(--hextech-gold-bright)',
                fontSize: '0.72rem',
                fontWeight: 700,
              }}
            >
              <span>📲</span>
              <span>Instalar</span>
            </button>
          )}

          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '6px 11px',
            borderRadius: '20px',
            backgroundColor: gameState.online ? 'rgba(37, 187, 132, 0.12)' : 'rgba(232, 64, 87, 0.12)',
            border: `1px solid ${gameState.online ? 'rgba(37, 187, 132, 0.5)' : 'rgba(232, 64, 87, 0.5)'}`,
          }}>
            <span style={{
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              backgroundColor: gameState.online ? 'var(--riot-green)' : 'var(--riot-red)',
              boxShadow: gameState.online ? '0 0 8px var(--riot-green)' : 'none',
            }} />
            <span style={{
              fontSize: '0.7rem',
              fontWeight: 800,
              color: gameState.online ? 'var(--riot-green)' : 'var(--riot-red)',
              letterSpacing: '0.5px',
            }}>
              {gameState.online ? 'ONLINE' : 'OFFLINE'}
            </span>
          </div>
        </div>
      </header>

      {/* Banner de Estado Flotante */}
      {statusBanner && (
        <div style={{
          padding: '10px 14px',
          borderRadius: '14px',
          fontSize: '0.8rem',
          fontWeight: 600,
          textAlign: 'center',
          marginTop: '8px',
          backgroundColor:
            statusBanner.type === 'success' ? 'rgba(37, 187, 132, 0.16)'
              : statusBanner.type === 'error' ? 'rgba(232, 64, 87, 0.16)'
              : 'rgba(10, 200, 185, 0.14)',
          color:
            statusBanner.type === 'success' ? '#58e2af'
              : statusBanner.type === 'error' ? '#ff7c8d'
              : '#5eead4',
        }}>
          {statusBanner.text}
        </div>
      )}

      {/* ================================================================= */}
      {/* PANTALLA 1: ESPERA Y BOTÓN CENTRAL DE ACEPTAR                     */}
      {/* ================================================================= */}
      {activeView === 'lobby' && (
        <section style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '28px',
          padding: '20px 0',
        }}>
          <div style={{ textAlign: 'center' }}>
            <span style={{
              fontSize: '0.75rem',
              letterSpacing: '2px',
              textTransform: 'uppercase',
              color: isReadyCheck ? 'var(--hextech-blue)' : 'var(--text-muted)',
              fontWeight: 700,
            }}>
              {getPhaseLabel()}
            </span>
          </div>

          {isReadyCheck ? (
            <button
              onClick={handleAcceptMatch}
              disabled={isAccepting || hasAccepted || !gameState.online}
              style={{
                width: '220px',
                height: '220px',
                borderRadius: '50%',
                background: hasAccepted
                  ? 'radial-gradient(circle, rgba(37, 187, 132, 0.35) 0%, rgba(11, 22, 42, 0.9) 100%)'
                  : 'radial-gradient(circle, #0ac8b9 0%, #0397ab 55%, #005a82 100%)',
                border: hasAccepted ? '3px solid var(--riot-green)' : '3px solid var(--hextech-gold-bright)',
                color: '#ffffff',
                fontSize: '1.35rem',
                fontWeight: 900,
                letterSpacing: '1.5px',
                textTransform: 'uppercase',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                boxShadow: hasAccepted
                  ? '0 0 35px rgba(37, 187, 132, 0.45)'
                  : '0 0 50px rgba(10, 200, 185, 0.6), inset 0 0 20px rgba(255, 255, 255, 0.25)',
                transform: isAccepting ? 'scale(0.95)' : 'scale(1)',
              }}
            >
              <span style={{ fontSize: '2.2rem' }}>{hasAccepted ? '✓' : '⚔️'}</span>
              <span>{hasAccepted ? 'Aceptada' : isAccepting ? 'Aceptando' : 'Aceptar'}</span>
            </button>
          ) : (
            <button
              onClick={
                gameState.phase === 'Matchmaking'
                  ? handleCancelQueue
                  : gameState.phase === 'Lobby' && gameState.online
                    ? handleStartQueue
                    : undefined
              }
              disabled={!gameState.online || (gameState.phase !== 'Lobby' && gameState.phase !== 'Matchmaking')}
              style={{
                width: '205px',
                height: '205px',
                borderRadius: '50%',
                background: gameState.phase === 'Lobby' && gameState.online
                  ? 'radial-gradient(circle, rgba(10, 200, 185, 0.25) 0%, rgba(11, 22, 42, 0.85) 75%)'
                  : 'radial-gradient(circle, rgba(10, 200, 185, 0.14) 0%, rgba(7, 14, 28, 0.45) 70%)',
                border: gameState.phase === 'Matchmaking'
                  ? '2px solid rgba(10, 200, 185, 0.7)'
                  : gameState.phase === 'Lobby' && gameState.online
                    ? '2px solid var(--hextech-gold)'
                    : '1px solid rgba(10, 200, 185, 0.28)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                boxShadow: gameState.phase === 'Matchmaking'
                  ? '0 0 45px rgba(10, 200, 185, 0.28)'
                  : '0 0 40px rgba(10, 200, 185, 0.12)',
                textAlign: 'center',
                padding: '20px',
                cursor: gameState.online && (gameState.phase === 'Lobby' || gameState.phase === 'Matchmaking')
                  ? 'pointer'
                  : 'default',
              }}
            >
              {gameState.phase === 'Matchmaking' ? (
                <>
                  <span style={{
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    letterSpacing: '1.5px',
                    textTransform: 'uppercase',
                    color: 'var(--hextech-blue)',
                  }}>
                    En Cola
                  </span>
                  <span style={{
                    fontSize: '2.35rem',
                    fontWeight: 900,
                    color: '#ffffff',
                    fontVariantNumeric: 'tabular-nums',
                    letterSpacing: '1px',
                  }}>
                    {formatQueueTime(queueSeconds)}
                  </span>
                  <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                    Toca para cancelar
                  </span>
                </>
              ) : gameState.phase === 'Lobby' && gameState.online ? (
                <>
                  <span style={{ fontSize: '2rem' }}>⚔️</span>
                  <span style={{
                    fontSize: '1.05rem',
                    fontWeight: 900,
                    letterSpacing: '1px',
                    textTransform: 'uppercase',
                    color: 'var(--hextech-gold-bright)',
                  }}>
                    Buscar Partida
                  </span>
                </>
              ) : (
                <>
                  <span style={{ fontSize: '2rem', opacity: gameState.online ? 1 : 0.4 }}>
                    {gameState.online ? '🛡️' : '🔌'}
                  </span>
                  <span style={{
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    color: 'var(--text-main)',
                    lineHeight: 1.35,
                  }}>
                    {!gameState.online ? 'Abre LoL Remote en tu PC' : 'Abre una sala en LoL'}
                  </span>
                </>
              )}
            </button>
          )}

          {/* Acceso manual discreto a Selección */}
          <button
            onClick={() => setActiveView('champSelect')}
            style={{
              background: 'transparent',
              color: 'var(--text-muted)',
              fontSize: '0.76rem',
              textDecoration: 'underline',
              opacity: 0.75,
              marginTop: '8px',
            }}
          >
            Ir a Selección de Campeón →
          </button>
        </section>
      )}

      {/* ================================================================= */}
      {/* PANTALLA 2: SELECCIÓN (BANEAR, PICKEAR Y 3 RUNAS)                 */}
      {/* ================================================================= */}
      {activeView === 'champSelect' && (
        <section style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
          paddingTop: '14px',
        }}>
          {/* Barra superior de fase */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '0 4px',
          }}>
            <span style={{
              fontSize: '0.75rem',
              letterSpacing: '1.5px',
              textTransform: 'uppercase',
              fontWeight: 800,
              color: isMyBanTurn
                ? 'var(--riot-red)'
                : isMyPickTurn
                  ? 'var(--riot-green)'
                  : 'var(--hextech-gold)',
            }}>
              {isMyBanTurn
                ? '🚫 ¡TU TURNO DE BANEAR!'
                : isMyPickTurn
                  ? '● ¡TU TURNO DE ELEGIR!'
                  : isChampSelect
                    ? '● EN SELECCIÓN'
                    : 'MODO VISTA PREVIA'}
            </span>

            <button
              onClick={() => setActiveView('lobby')}
              style={{
                background: 'transparent',
                color: 'var(--text-muted)',
                fontSize: '0.74rem',
                fontWeight: 600,
              }}
            >
              ← Volver
            </button>
          </div>

          {/* Campeón Elegido + Botones Directos */}
          {selectedChamp ? (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 12px',
              borderRadius: '16px',
              background: 'rgba(10, 20, 40, 0.55)',
              backdropFilter: 'blur(12px)',
              border: `1px solid ${isMyBanTurn ? 'rgba(232, 64, 87, 0.6)' : 'rgba(200, 170, 110, 0.5)'}`,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selectedChamp.iconUrl}
                  alt={selectedChamp.name}
                  style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '12px',
                    objectFit: 'cover',
                  }}
                />
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: '1.05rem', fontWeight: 900, color: 'var(--hextech-gold-bright)' }}>
                    {selectedChamp.name}
                  </span>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    {isMyBanTurn ? 'Listo para banear' : 'Toca Fijar o elige Runas'}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                {!isMyBanTurn && (
                  <button
                    onClick={handleOpenRunes}
                    style={{
                      background: showRunes ? 'rgba(10, 200, 185, 0.25)' : 'rgba(10, 200, 185, 0.14)',
                      border: '1px solid rgba(10, 200, 185, 0.5)',
                      color: '#5eead4',
                      borderRadius: '10px',
                      padding: '8px 10px',
                      fontSize: '0.76rem',
                      fontWeight: 800,
                    }}
                  >
                    ✨ Runas
                  </button>
                )}

                <button
                  onClick={handlePrimaryChampAction}
                  disabled={isActing || !gameState.online}
                  style={{
                    background: isMyBanTurn
                      ? 'linear-gradient(135deg, #a81c30 0%, #e84057 100%)'
                      : 'linear-gradient(135deg, #c89b3c 0%, #f0e6d2 100%)',
                    color: isMyBanTurn ? '#ffffff' : '#091428',
                    borderRadius: '10px',
                    padding: '8px 14px',
                    fontSize: '0.8rem',
                    fontWeight: 900,
                  }}
                >
                  {isActing ? '...' : isMyBanTurn ? '🚫 Banear' : '🔒 Fijar'}
                </button>
              </div>
            </div>
          ) : (
            <div style={{
              padding: '12px',
              textAlign: 'center',
              color: 'var(--text-muted)',
              fontSize: '0.84rem',
            }}>
              {isMyBanTurn ? 'Elige un campeón para banear' : 'Elige un campeón abajo (doble toque para fijar)'}
            </div>
          )}

          {/* Panel Desplegable de las 3 Runas Recomendadas por LoL */}
          {showRunes && selectedChamp && (
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              padding: '12px',
              borderRadius: '14px',
              background: 'rgba(7, 14, 28, 0.75)',
              border: '1px solid rgba(10, 200, 185, 0.35)',
            }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#5eead4', textTransform: 'uppercase' }}>
                3 Runas sugeridas para {selectedChamp.name}
              </span>
              {loadingRunes ? (
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Consultando a LoL...</span>
              ) : runeOptions.length > 0 ? (
                runeOptions.map((r) => (
                  <button
                    key={r.index}
                    onClick={() => handleApplyRune(r.index)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      background: 'rgba(255, 255, 255, 0.05)',
                      border: '1px solid rgba(200, 170, 110, 0.25)',
                      color: 'var(--text-main)',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      textAlign: 'left',
                    }}
                  >
                    <span>✨ {r.name}</span>
                    <span style={{ fontSize: '0.72rem', color: 'var(--hextech-gold)' }}>Aplicar →</span>
                  </button>
                ))
              ) : (
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Entra a selección de campeón en LoL para cargar las 3 runas recomendadas.
                </span>
              )}
            </div>
          )}

          {/* Buscador Limpio */}
          <div style={{ position: 'relative', width: '100%' }}>
            <input
              type="text"
              placeholder="Buscar campeón (ej: Yasuo, Ahri)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '12px 36px 12px 14px',
                backgroundColor: 'rgba(11, 22, 42, 0.65)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                borderRadius: '14px',
                color: 'var(--text-main)',
                fontSize: '0.88rem',
              }}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                style={{
                  position: 'absolute',
                  right: '10px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'transparent',
                  color: 'var(--text-muted)',
                  fontSize: '0.9rem',
                  padding: '4px 8px',
                }}
              >
                ✕
              </button>
            )}
          </div>

          {/* Galería Táctil Sin Cajas */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(5, 1fr)',
            gap: '10px',
            maxHeight: '300px',
            overflowY: 'auto',
            padding: '4px 2px',
          }}>
            {filteredChampions.slice(0, 35).map((c) => {
              const isSelected = selectedChamp && Number(c.key) === Number(selectedChamp.key);
              return (
                <div
                  key={`champ-${c.key}`}
                  onClick={() => handleSelectChampion(c)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    cursor: 'pointer',
                    padding: '4px',
                    borderRadius: '10px',
                    backgroundColor: isSelected ? 'rgba(200, 170, 110, 0.18)' : 'transparent',
                    border: isSelected ? '1px solid var(--hextech-gold)' : '1px solid transparent',
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={c.iconUrl}
                    alt={c.name}
                    style={{
                      width: '46px',
                      height: '46px',
                      borderRadius: '10px',
                      objectFit: 'cover',
                      opacity: isSelected ? 1 : 0.85,
                    }}
                  />
                  <span style={{
                    fontSize: '0.62rem',
                    textAlign: 'center',
                    marginTop: '4px',
                    color: isSelected ? 'var(--hextech-gold-bright)' : 'var(--text-muted)',
                    fontWeight: isSelected ? 800 : 500,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    maxWidth: '52px',
                  }}>
                    {c.name}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Footer minimalista */}
      <footer style={{
        textAlign: 'center',
        fontSize: '0.68rem',
        color: 'var(--text-muted)',
        opacity: 0.6,
        paddingTop: '12px',
      }}>
        LoL Remote &bull; Control Remoto
      </footer>

      {/* Modal de Instrucciones para iPhone / iPad */}
      {showIosModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.85)',
          backdropFilter: 'blur(8px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px',
          zIndex: 9999,
        }}>
          <div style={{
            backgroundColor: 'var(--bg-card)',
            border: '2px solid var(--hextech-gold)',
            borderRadius: '20px',
            padding: '24px',
            maxWidth: '360px',
            width: '100%',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}>
            <span style={{ fontSize: '2rem' }}>📲</span>
            <h3 style={{
              margin: 0,
              fontSize: '1.15rem',
              color: 'var(--hextech-gold-bright)',
              fontWeight: 900,
              textTransform: 'uppercase',
            }}>
              Instalar en iPhone / iPad
            </h3>
            <p style={{
              margin: 0,
              fontSize: '0.86rem',
              lineHeight: 1.5,
              color: 'var(--text-main)',
              textAlign: 'left',
            }}>
              1. Toca el botón <strong>Compartir (⎋)</strong> en la barra inferior de Safari.<br /><br />
              2. Presiona <strong>&quot;Agregar a la pantalla de inicio&quot; (+)</strong>.
            </p>
            <button
              onClick={() => setShowIosModal(false)}
              style={{
                padding: '12px',
                borderRadius: '10px',
                backgroundColor: 'var(--hextech-gold)',
                color: '#091428',
                fontWeight: 800,
                fontSize: '0.9rem',
              }}
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
