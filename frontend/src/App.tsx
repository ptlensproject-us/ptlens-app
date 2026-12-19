import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from "./app/AuthContext";
import { ToastProvider } from "./app/ToastContext";
import { AppRouter } from "./routes/AppRouter";

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <AppRouter />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
