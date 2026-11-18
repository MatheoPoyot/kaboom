import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router'
import '@fontsource/fredoka/600.css'
import '@fontsource/fredoka/700.css'
import '@fontsource/nunito/400.css'
import '@fontsource/nunito/700.css'
import '@fontsource/nunito/800.css'
import { Toaster } from '@/components/ui/sonner'
import { Home } from './screens/Home'
import { HostGame } from './screens/HostGame'
import { HostPick } from './screens/HostPick'
import { Join } from './screens/Join'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/host" element={<HostPick />} />
        <Route path="/host/:pin" element={<HostGame />} />
        <Route path="/j/:pin" element={<Join />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </BrowserRouter>
    <Toaster position="top-center" />
  </StrictMode>,
)
