import { lazy, Suspense, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useOutlet } from 'react-router-dom'
import { BrandLogo } from '../components/BrandLogo'
import { useSettings } from '../state/hooks'
import { adminLogin, adminLogout, useAdminAuth } from './auth'
import { SUPABASE_CONFIGURED } from '../data/config'
import { requireSupabase } from '../lib/supabase'
import { ADMIN_BASE, adminUrl } from './base'
import { Modal } from './ui'
import { Icon, type IconName } from './Icons'
import { countNewOrders, countNewQuotes } from './remote/repo'
import RemoteBundles from './pages/RemoteBundles'
import RemoteCustomers from './pages/RemoteCustomers'
import RemoteDashboard from './pages/RemoteDashboard'
import RemotePurchases from './pages/RemotePurchases'
import RemoteCategories from './pages/RemoteCategories'
import RemoteOrders from './pages/RemoteOrders'
import RemoteProducts from './pages/RemoteProducts'
import RemoteQuotes from './pages/RemoteQuotes'
import RemoteWholesalePricing from './pages/RemoteWholesalePricing'
import RemoteSettings from './pages/RemoteSettings'
import RemoteTraders from './pages/RemoteTraders'
import '../styles/admin.css'

// the 3D libraries and map data are only downloaded when this page is opened
const RemoteDistribution = lazy(() => import('./pages/RemoteDistribution'))

function Login() {
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const s = useSettings()
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    const result = await adminLogin(email, pw)
    setErr(result.message ?? '')
    setBusy(false)
  }
  return (
    <div className="a-login">
      <form className="a-login__box" onSubmit={submit}>
        <div className="a-login__logo">
          <BrandLogo name={s.businessName} variant="full" className="brandlogo--login" />
        </div>
        <h1>Espace administrateur</h1>
        <div className="field">
          <label htmlFor="email">Adresse e-mail</label>
          <input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </div>
        <div className="field">
          <label htmlFor="pw">Mot de passe</label>
          <input id="pw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} aria-invalid={Boolean(err)} required />
          {err && <div className="field__msg field__msg--error" role="alert">{err}</div>}
        </div>
        {!SUPABASE_CONFIGURED && (
          <div className="alert alert--warn" role="status">
            Connexion Supabase non configurée. Vérifiez les variables VITE_SUPABASE_URL et VITE_SUPABASE_PUBLISHABLE_KEY.
          </div>
        )}
        <button type="submit" className="btn btn--primary btn--block" disabled={!SUPABASE_CONFIGURED || busy || !email.trim() || !pw}>
          {busy ? 'Connexion…' : 'Se connecter'}
        </button>
        <p className="muted small a-login__note">
          Accès réservé à l’équipe de la boutique.
        </p>
        <Link to="/" className="link">
          ← Retour à la boutique
        </Link>
      </form>
    </div>
  )
}

const NAV: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: adminUrl(), label: "Vue d'ensemble", icon: 'dashboard', end: true },
  { to: adminUrl('commandes'), label: 'Commandes détail', icon: 'orders' },
  { to: adminUrl('produits'), label: 'Produits & stock', icon: 'products' },
  { to: adminUrl('categories'), label: 'Catégories', icon: 'categories' },
  { to: adminUrl('devis'), label: 'Demandes de devis (gros)', icon: 'quotes' },
  { to: adminUrl('achats'), label: 'Achats & charges', icon: 'purchases' },
  { to: adminUrl('packs'), label: 'Packs', icon: 'packs' },
  { to: adminUrl('prix-gros'), label: 'Prix de gros (privé)', icon: 'lock' },
  { to: adminUrl('clients'), label: 'Clients', icon: 'users' },
  { to: adminUrl('commercants'), label: 'Commerçants (gros)', icon: 'traders' },
  { to: adminUrl('carte'), label: 'Carte de distribution', icon: 'map' },
  { to: adminUrl('parametres'), label: 'Paramètres', icon: 'settings' },
]


const BG_KEY = 'awani_admin_bg_v1'
const readBg = (): string | null => {
  try { return localStorage.getItem(BG_KEY) } catch { return null }
}
/** Shrinks the chosen picture (max 1400 px, JPEG) so it stays light in storage and fast to paint. */
function shrinkImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, 1400 / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(img.width * k))
      c.height = Math.max(1, Math.round(img.height * k))
      c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      resolve(c.toDataURL('image/jpeg', 0.72))
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image')) }
    img.src = url
  })
}

function BgPicker({ onClose, onChange }: { onClose: () => void; onChange: (v: string | null) => void }) {
  const [msg, setMsg] = useState('')
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    try {
      const data = await shrinkImage(f)
      try { localStorage.setItem(BG_KEY, data) } catch { setMsg('Image gardée pour cette session seulement (stockage plein).') }
      onChange(data)
      onClose()
    } catch {
      setMsg('Image illisible. Essayez un fichier JPG ou PNG.')
    }
  }
  return (
    <Modal title="Arrière-plan de l’administration" onClose={onClose}>
      <p className="muted">Choisissez une photo (par exemple votre fond d’écran). Elle apparaît floutée derrière les cartes en verre. Elle reste sur cet appareil.</p>
      <input type="file" accept="image/*" onChange={pick} aria-label="Choisir une image d’arrière-plan" />
      {msg && <div className="alert alert--warn" role="status">{msg}</div>}
      <div className="a-actions">
        <button type="button" className="btn btn--ghost" onClick={() => { try { localStorage.removeItem(BG_KEY) } catch { /* ignore */ } onChange(null); onClose() }}>Remettre le fond par défaut</button>
      </div>
    </Modal>
  )
}

/** Fade/blur out the current page, then fade the next one in. Content stays mounted while it fades out. */
function PageTransition() {
  const loc = useLocation()
  const outlet = useOutlet()
  const latest = useRef(outlet)
  useEffect(() => {
    latest.current = outlet
  })
  const [shown, setShown] = useState({ key: loc.pathname, el: outlet })
  const [out, setOut] = useState(false)
  useEffect(() => {
    if (loc.pathname === shown.key) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduce) {
      setShown({ key: loc.pathname, el: latest.current })
      return
    }
    setOut(true)
    const id = window.setTimeout(() => {
      setShown({ key: loc.pathname, el: latest.current })
      setOut(false)
      window.scrollTo({ top: 0 })
    }, 320)
    return () => window.clearTimeout(id)
  }, [loc.pathname, shown.key])
  const live = !out && shown.key === loc.pathname
  return (
    <div key={shown.key} className={out ? 'a-page a-page--out' : 'a-page'}>
      {live ? outlet : shown.el}
    </div>
  )
}

function Shell() {
  const s = useSettings()
  const [newOrders, setNewOrders] = useState(0)
  const [newQuotes, setNewQuotes] = useState(0)
  const [open, setOpen] = useState(false)
  const [bg, setBg] = useState<string | null>(readBg)
  const [bgOpen, setBgOpen] = useState(false)
  const loc = useLocation()
  useEffect(() => setOpen(false), [loc.pathname])
  useEffect(() => {
    let alive = true
    const tick = () => {
      countNewOrders(requireSupabase()).then((n) => alive && setNewOrders(n)).catch(() => {})
      countNewQuotes(requireSupabase()).then((n) => alive && setNewQuotes(n)).catch(() => {})
    }
    void tick()
    const id = window.setInterval(tick, 30000)
    return () => {
      alive = false
      window.clearInterval(id)
    }
  }, [])
  const badge = (to: string) => (to.endsWith('commandes') ? newOrders : to.endsWith('devis') ? newQuotes : 0)

  return (
    <div className={bg ? 'a-shell a-shell--img' : 'a-shell'}>
      {bg && <div className="a-bg" style={{ backgroundImage: `url(${bg})` }} aria-hidden="true" />}
      <header className="a-top">
        <button type="button" className="btn btn--ghost btn--sm a-top__menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          Menu
        </button>
        <strong>{s.businessName} · Admin</strong>
        <Link to="/" className="link a-top__site">
          Voir la boutique
        </Link>
      </header>
      <aside className={open ? 'a-side a-side--open' : 'a-side'}>
        <div className="a-side__brand">
          <BrandLogo name={s.businessName} className="brandlogo--side" />
          <small>Administration</small>
        </div>
        <nav aria-label="Administration">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => (isActive ? 'a-nav a-nav--on' : 'a-nav')}>
              <span className="a-nav__ico"><Icon name={n.icon} /></span>
              <span className="a-nav__txt">{n.label}</span>
              {badge(n.to) > 0 && <b className="a-nav__badge">{badge(n.to)}</b>}
            </NavLink>
          ))}
        </nav>
        <div className="a-side__foot">
          <Link to="/" className="a-nav">
            <span className="a-nav__ico"><Icon name="shop" /></span>
            <span className="a-nav__txt">Voir la boutique</span>
          </Link>
          <button type="button" className="a-nav a-nav--btn" onClick={() => setBgOpen(true)}>
            <span className="a-nav__ico"><Icon name="image" /></span>
            <span className="a-nav__txt">Arrière-plan</span>
          </button>
          <button type="button" className="a-nav a-nav--btn" onClick={adminLogout}>
            <span className="a-nav__ico"><Icon name="logout" /></span>
            <span className="a-nav__txt">Se déconnecter</span>
          </button>
        </div>
      </aside>
      <main className="a-main">
        <PageTransition />
      </main>
      {bgOpen && <BgPicker onClose={() => setBgOpen(false)} onChange={setBg} />}
    </div>
  )
}

export default function AdminApp() {
  const auth = useAdminAuth()
  // the admin must never be indexed by search engines
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    const title = document.title
    document.title = 'Administration'
    // installable app: manifest + service worker live inside the secret path (see vite.config.ts)
    const font = document.createElement('link')
    font.rel = 'stylesheet'
    font.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap'
    document.head.appendChild(font)
    const manifest = document.createElement('link')
    manifest.rel = 'manifest'
    manifest.href = `${ADMIN_BASE}/manifest.webmanifest`
    document.head.appendChild(manifest)
    const touch = document.createElement('link')
    touch.rel = 'apple-touch-icon'
    touch.href = '/admin-icon-192.png'
    document.head.appendChild(touch)
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register(`${ADMIN_BASE}/sw.js`, { scope: `${ADMIN_BASE}/` }).catch(() => {})
    }
    return () => {
      meta.remove()
      manifest.remove()
      touch.remove()
      font.remove()
      document.title = title
    }
  }, [])
  if (!auth.ready) return <div className="a-login"><p className="muted">Vérification de la session…</p></div>
  if (!auth.authenticated) return <Login />
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<RemoteDashboard />} />
        <Route path="commandes" element={<RemoteOrders />} />
        <Route path="devis" element={<RemoteQuotes />} />
        <Route path="produits" element={<RemoteProducts />} />
        <Route path="categories" element={<RemoteCategories />} />
        <Route path="stock" element={<Navigate to={adminUrl('produits')} replace />} />
        <Route path="achats" element={<RemotePurchases />} />
        <Route path="packs" element={<RemoteBundles />} />
        <Route path="prix-detail" element={<Navigate to={adminUrl('produits')} replace />} />
        <Route path="prix-gros" element={<RemoteWholesalePricing />} />
        <Route path="clients" element={<RemoteCustomers />} />
        <Route path="commercants" element={<RemoteTraders />} />
        <Route path="carte" element={<Suspense fallback={<p className="muted" role="status">Chargement de la carte…</p>}><RemoteDistribution /></Suspense>} />
        <Route path="parametres" element={<RemoteSettings />} />
        <Route path="*" element={<Navigate to={adminUrl()} replace />} />
      </Route>
    </Routes>
  )
}
