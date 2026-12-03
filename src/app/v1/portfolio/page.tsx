import LoginRequired from "@/components/LoginRequired"
import PortfolioClient from "./PortfolioClient"

export default function PortfolioPage() {
  return (
    <LoginRequired
      className="min-h-[75vh]"
      title="Sign in to view your portfolio"
      description="Connect your wallet or create an account to manage your assets and view activity."
    >
      <PortfolioClient />
    </LoginRequired>
  )
}
