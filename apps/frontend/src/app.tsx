import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './layouts/appLayout';
import { DashboardPage } from './pages/dashboardPage';
import { UploadPage } from './pages/uploadPage';
import { DocumentsPage } from './pages/documentsPage';
import { DocumentDetailPage } from './pages/documentDetailPage';

export const App = () => (
  <AppLayout>
    <Routes>
      <Route path="/" element={<DashboardPage />} />
      <Route path="/upload" element={<UploadPage />} />
      <Route path="/documents" element={<DocumentsPage />} />
      <Route path="/documents/:id" element={<DocumentDetailPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </AppLayout>
);

export default App;
