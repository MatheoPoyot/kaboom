import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router'
import '@fontsource/fredoka/600.css'
import '@fontsource/fredoka/700.css'
import '@fontsource/nunito/400.css'
import '@fontsource/nunito/700.css'
import '@fontsource/nunito/800.css'
import { Toaster } from '@/components/ui/sonner'
import { Account } from './screens/Account'
import { Admin } from './screens/Admin'
import { Forgot, Login, Reset, Verify } from './screens/Auth'
import { Editor } from './screens/Editor'
import { Home } from './screens/Home'
import { HostGame } from './screens/HostGame'
import { HostPick } from './screens/HostPick'
import { Join } from './screens/Join'
import { Legal } from './screens/Legal'
import { Library } from './screens/Library'
import { MyQuizzes } from './screens/MyQuizzes'
import { QuizPage } from './screens/QuizPage'
import { Remote } from './screens/Remote'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/host" element={<HostPick />} />
        <Route path="/host/:pin" element={<HostGame />} />
        <Route path="/j/:pin" element={<Join />} />
        <Route path="/remote/:pin" element={<Remote />} />
        <Route path="/login" element={<Login />} />
        <Route path="/verify" element={<Verify />} />
        <Route path="/forgot" element={<Forgot />} />
        <Route path="/reset" element={<Reset />} />
        <Route path="/account" element={<Account />} />
        <Route path="/quizzes" element={<MyQuizzes />} />
        <Route path="/quizzes/:id" element={<Editor />} />
        <Route path="/library" element={<Library />} />
        <Route path="/q/:id" element={<QuizPage />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/legal" element={<Legal />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </BrowserRouter>
    <Toaster position="top-center" />
  </StrictMode>,
)
