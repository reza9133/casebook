import { Link } from "react-router-dom";
import { Mark } from "../components/Logo";

export default function NotFound() {
  return (
    <div className="wrap page center" style={{ paddingTop: 80 }}>
      <Mark size={96} animate />
      <h1 style={{ marginTop: 18 }}>Page not found</h1>
      <p className="lede" style={{ margin: "0 auto 24px" }}>The court has no record of this page. It may have been moved, or the address is mistyped.</p>
      <Link className="btn lg" to="/">Back to the court</Link>
    </div>
  );
}
