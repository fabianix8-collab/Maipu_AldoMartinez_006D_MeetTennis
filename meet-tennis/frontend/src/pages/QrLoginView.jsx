import { useEffect, useState } from 'react';
import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import BrandLogo from '../components/BrandLogo.jsx';
import LanguageSelector from '../components/LanguageSelector.jsx';
import TennisBackground from '../components/TennisBackground.jsx';
import { useLanguage } from '../lib/i18n.js';
import { borrarAccesoQr, iniciarSesionQr, leerAccesoQr, QR_INVALIDO } from '../lib/qrLogin.js';

export default function QrLoginView() {
  const { t } = useLanguage();
  const { key, hash } = useLocation();
  const [intento, setIntento] = useState(0);
  const [estado, setEstado] = useState({ cargando: true, mensaje: '', reintentar: false });

  useEffect(() => {
    const acceso = leerAccesoQr();
    let activo = true;
    const solicitud = acceso ? iniciarSesionQr(acceso) : Promise.reject(new Error(QR_INVALIDO));
    solicitud.then((data) => {
      if (!activo) return;
      try {
        localStorage.setItem('meettennis_auth', JSON.stringify(data));
      } catch {
        throw new Error('Permite el almacenamiento del navegador para iniciar sesión.');
      }
      borrarAccesoQr();
      // Recargar limpia el estado de cualquier cuenta abierta antes del escaneo.
      window.location.replace('/');
    }).catch((error) => {
      if (!activo) return;
      const mensaje = error.name === 'AbortError'
        ? 'El servidor tardó demasiado en responder. Inténtalo de nuevo.'
        : error instanceof TypeError ? 'No se pudo conectar con el servidor.' : error.message;
      setEstado({ cargando: false, mensaje, reintentar: Boolean(acceso) });
    });
    return () => { activo = false; };
  }, [key, hash, intento]);

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-slate-900 px-4 py-6">
      <TennisBackground />
      <LanguageSelector className="absolute right-4 top-4 z-20" />
      <main className="relative mx-auto flex min-h-[calc(100dvh-3rem)] max-w-md flex-col justify-center">
        <BrandLogo homeLink={false} className="mx-auto mb-6 h-32 sm:h-36" />
        <div className="rounded-2xl border border-slate-700/50 bg-slate-900/60 p-6 text-center shadow-2xl backdrop-blur-md">
          <h1 className="text-2xl font-bold text-slate-100">{t('Acceso con QR')}</h1>
          {estado.cargando ? (
            <div role="status" className="mt-6 text-slate-300">
              <Loader2 className="mx-auto mb-4 h-8 w-8 animate-spin text-emerald-400" aria-hidden="true" />
              <p>{t('Iniciando sesión...')}</p>
              <p className="mt-2 text-sm text-slate-400">{t('Entrarás automáticamente a MeetTennis.')}</p>
            </div>
          ) : (
            <>
              <div role="alert" className="mt-6 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
                <AlertCircle className="mx-auto mb-3 h-6 w-6" aria-hidden="true" />
                <p>{t(estado.mensaje)}</p>
              </div>
              {estado.reintentar && (
                <button type="button" onClick={() => {
                  setEstado({ cargando: true, mensaje: '', reintentar: false });
                  setIntento((valor) => valor + 1);
                }} className="mt-5 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 font-semibold text-white hover:bg-emerald-700">
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  {t('Reintentar')}
                </button>
              )}
              <Link to="/login" onClick={() => borrarAccesoQr()} className="mt-4 inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-emerald-400 hover:text-emerald-300">
                {t('Iniciar sesión')}
              </Link>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
