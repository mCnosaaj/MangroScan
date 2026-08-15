import { AppRoutes } from "./routes/AppRoutes";
import { ApiStatusBanner } from "./components/feedback/ApiStatusBanner";

export function App() {
  return <><ApiStatusBanner /><AppRoutes /></>;
}
