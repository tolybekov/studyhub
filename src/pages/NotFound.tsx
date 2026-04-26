import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

const NotFound = () => (
  <div className="min-h-screen flex flex-col items-center justify-center bg-background gap-4 px-4 text-center">
    <h1 className="text-4xl font-semibold tracking-tight">404</h1>
    <p className="text-muted-foreground">This page doesn't exist.</p>
    <Button asChild>
      <Link to="/groups">Go to Study Groups</Link>
    </Button>
  </div>
);

export default NotFound;
