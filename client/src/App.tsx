import { Switch, Route, useLocation, useSearch, Redirect } from "wouter";
import { queryClient, apiRequest } from "./lib/queryClient";
import { QueryClientProvider, useQuery, useMutation } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppNav, Breadcrumb, MobileNav, UserMenu } from "@/components/app-nav";
import { ThemeToggle } from "@/components/theme-toggle";
import { useAuth } from "@/hooks/use-auth";
import { useEffect, useState } from "react";
import { Users, X, Eye, Menu, MessageSquareText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { GlobalAIChat, openAIChat } from "@/components/global-ai-chat";
import { GlobalSearch } from "@/components/global-search";

import { ErrorBoundary } from "@/components/error-boundary";
import { forgetFirmData } from "@/lib/firm-cache";
import NotFound from "@/pages/not-found";
import { LandingPage } from "@/components/landing-page";
import AdminDashboard from "@/pages/admin-dashboard";
import AdminClients from "@/pages/admin-clients";
import AdminKnowledgeBase from "@/pages/admin-knowledge-base";
import AdminSecurity from "@/pages/admin-security";
import Contacts from "@/pages/contacts";
import News from "@/pages/news";
import MediaDirectoryPage from "@/pages/media-directory";
import NetworkPage from "@/pages/network";
import SettingsPage from "@/pages/settings";
import MattersPage from "@/pages/matters";
import MatterDetailPage from "@/pages/matter-detail";
import KnowledgeBase from "@/pages/knowledge-base";
import Security from "@/pages/security";
import ClientPortals from "@/pages/client-portals";
import ClientResources from "@/pages/client-resources";
import PublicPortal from "@/pages/public-portal";
import AIAgentPage from "@/pages/ai-agent";
import SourcesPage from "@/pages/sources";
import ClientSignupPage from "@/pages/client-signup";
import VerifyEmailPage from "@/pages/verify-email";
import SetPasswordPage from "@/pages/set-password";
import LoginPage from "@/pages/login";
import ForgotPasswordPage from "@/pages/forgot-password";
import ResetPasswordPage from "@/pages/reset-password";
import AdminApplications from "@/pages/admin-applications";
import AdminBusinessDev from "@/pages/admin-business-dev";
import AdminTech from "@/pages/admin-tech";
import BillTrackingPage from "@/pages/bill-tracking";
import PredictionsPage from "@/pages/predictions";
import SocialTrackingPage from "@/pages/social-tracking";
import InfluencerTrackingPage from "@/pages/influencer-tracking";
import StaffersPage from "@/pages/staffers";
import StafferDetailPage from "@/pages/staffer-detail";
import StafferIntelligencePage from "@/pages/staffer-intelligence";
import CongressionalSchedulesPage from "@/pages/congressional-schedules";
import PowerSearchPage from "@/pages/power-search";
import RankTrackingPage from "@/pages/rank-tracking";
import BillMappingPage from "@/pages/bill-mapping";
import StateMapPage from "@/pages/state-map";
import AiAffairsPage from "@/pages/ai-affairs";
import StrategyBoardPage from "@/pages/strategy-board";
import SportsPage from "@/pages/sports";
import ModulesPage from "@/pages/modules";
import MarketingIntelligencePage from "@/pages/marketing-intelligence";
import LocalGovIntelligencePage from "@/pages/local-gov-intelligence";
import TermsPage from "@/pages/terms";
import PrivacyPage from "@/pages/privacy";
import SecurityPrivacyPage from "@/pages/security-privacy";
import DemoPage from "@/pages/demo";
import AdminDemos from "@/pages/admin-demos";
import AdminDemoAccess from "@/pages/admin-demo-access";
import BriefsListPage from "@/pages/briefs-list";
import BriefsNewPage from "@/pages/briefs-new";
import BriefDetailPage from "@/pages/briefs-detail";
import BriefPublicPage from "@/pages/brief-public";
import PressReleasesPage from "@/pages/press-releases";
import MorningBriefPage from "@/pages/morning-brief";
import OnboardingPage from "@/pages/onboarding";
import AcceptInvitePage from "@/pages/accept-invite";
import CardPublicPage from "@/pages/card-public";
import CardsPage from "@/pages/cards";
import CardDetailPage from "@/pages/card-detail";
import SymbolicLogicDemoPage from "@/pages/symbolic-logic-demo";

function MorningBriefRedirect() {
  const search = useSearch();
  return <Redirect to={`/dashboard${search ? `?${search}` : ""}`} />;
}

function AuthenticatedRouter() {
  return (
    <Switch>
      {/* Admin routes */}
      <Route path="/admin" component={AdminDashboard} />
      <Route path="/admin/clients" component={AdminClients} />
      <Route path="/admin/applications" component={AdminApplications} />
      <Route path="/admin/users" component={AdminDashboard} />
      <Route path="/admin/kb" component={AdminKnowledgeBase} />
      <Route path="/admin/security" component={AdminSecurity} />
      <Route path="/admin/business-dev" component={AdminBusinessDev} />
      <Route path="/admin/tech" component={AdminTech} />
      <Route path="/admin/demos" component={AdminDemos} />
      <Route path="/admin/demo-access" component={AdminDemoAccess} />
      <Route path="/admin/settings" component={SettingsPage} />
      
      {/* Client routes */}
      <Route path="/symbolic-logic-demo" component={SymbolicLogicDemoPage} />
      {/* Today (the Morning Brief) is the home page; old links forward to it. */}
      <Route path="/morning-brief" component={MorningBriefRedirect} />
      <Route path="/press-releases" component={PressReleasesPage} />
      <Route path="/briefs/new" component={BriefsNewPage} />
      <Route path="/briefs/:id" component={BriefDetailPage} />
      <Route path="/briefs" component={BriefsListPage} />
      <Route path="/cards/:id" component={CardDetailPage} />
      <Route path="/cards" component={CardsPage} />
      <Route path="/dashboard" component={MorningBriefPage} />
      <Route path="/contacts" component={Contacts} />
      <Route path="/news" component={News} />
      <Route path="/media" component={MediaDirectoryPage} />
      <Route path="/network" component={NetworkPage} />
      <Route path="/matters" component={MattersPage} />
      <Route path="/matters/:id" component={MatterDetailPage} />
      <Route path="/bills" component={BillTrackingPage} />
      <Route path="/bill-mapping" component={BillMappingPage} />
      <Route path="/states" component={StateMapPage} />
      <Route path="/ai-affairs" component={AiAffairsPage} />
      <Route path="/predictions" component={PredictionsPage} />
      <Route path="/social" component={SocialTrackingPage} />
      <Route path="/influencers" component={InfluencerTrackingPage} />
      <Route path="/staffers" component={StaffersPage} />
      <Route path="/staffers/:id" component={StafferDetailPage} />
      <Route path="/staffer-intelligence" component={StafferIntelligencePage} />
      <Route path="/schedules" component={CongressionalSchedulesPage} />
      <Route path="/power-search" component={PowerSearchPage} />
      <Route path="/organizations" component={PowerSearchPage} />
      <Route path="/rank-tracking" component={RankTrackingPage} />
      <Route path="/strategy" component={StrategyBoardPage} />
      <Route path="/ai-agent" component={AIAgentPage} />
      <Route path="/sources" component={SourcesPage} />
      <Route path="/portals" component={ClientPortals} />
      <Route path="/resources" component={ClientResources} />
      <Route path="/kb" component={KnowledgeBase} />
      <Route path="/security" component={Security} />
      <Route path="/settings" component={SettingsPage} />
      <Route path="/sports" component={SportsPage} />
      <Route path="/marketing" component={MarketingIntelligencePage} />
      <Route path="/local-gov" component={LocalGovIntelligencePage} />
      <Route path="/modules" component={ModulesPage} />
      
      {/* Default redirect based on role */}
      <Route path="/" component={HomeRedirect} />
      {/* Logged-out-only pages: a signed-in user reaching them (e.g. the
          landing page's "Log in" button) goes home instead of a 404. */}
      <Route path="/login" component={HomeRedirect} />
      <Route path="/signup" component={HomeRedirect} />
      <Route path="/forgot-password" component={HomeRedirect} />
      
      {/* Fallback */}
      <Route component={NotFound} />
    </Switch>
  );
}

function HomeRedirect() {
  const [, setLocation] = useLocation();
  const { user, isLoading } = useAuth();
  const { data: userRole, isLoading: roleLoading } = useQuery<{
    isSuperAdmin: boolean;
    clientId?: string;
    needsAssignment?: boolean;
  }>({
    queryKey: ["/api/user/role"],
    enabled: !!user,
  });
  
  useEffect(() => {
    if (!isLoading && !roleLoading && userRole) {
      if (userRole.isSuperAdmin) {
        setLocation("/admin");
      } else if (userRole.clientId) {
        setLocation("/dashboard");
      }
      // If needsAssignment, stay on page showing message
    }
  }, [userRole, isLoading, roleLoading, setLocation]);

  if (isLoading || roleLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full mx-auto" />
          <p className="text-muted-foreground mt-4">Loading...</p>
        </div>
      </div>
    );
  }

  if (userRole?.needsAssignment) {
    return (
      <div className="flex items-center justify-center h-full p-6">
        <div className="text-center max-w-md">
          <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
            <Users className="w-8 h-8 text-muted-foreground" />
          </div>
          <h2 className="text-xl font-semibold mb-2">Awaiting Assignment</h2>
          <p className="text-muted-foreground">
            Your account has been created, but you haven't been assigned to a client organization yet. 
            Please contact your administrator to be added to a client.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center h-full">
      <div className="text-center">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full mx-auto" />
        <p className="text-muted-foreground mt-4">Loading...</p>
      </div>
    </div>
  );
}

function AuthenticatedLayout() {
  const { toast } = useToast();
  const [location, navigate] = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const { data: userRole } = useQuery<{
    isSuperAdmin: boolean;
    impersonatingClientId?: string;
    impersonatingClientName?: string;
  }>({
    queryKey: ["/api/user/role"],
  });

  const stopImpersonateMutation = useMutation({
    mutationFn: async () => {
      return apiRequest("POST", "/api/admin/stop-impersonate");
    },
    onSuccess: () => {
      navigate("/admin");
      forgetFirmData();
      toast({ title: "Returned to admin view" });
    },
    onError: (error: Error) => {
      toast({ title: "Error exiting impersonation", description: error.message, variant: "destructive" });
    },
  });

  const isImpersonating = userRole?.isSuperAdmin && userRole?.impersonatingClientId;
  // Session-only: lets an admin hide the banner while recording demos.
  const [bannerHidden, setBannerHidden] = useState(false);

  return (
    <>
      <div className="flex h-screen w-full supports-[height:100dvh]:h-[100dvh]">
        <AppNav />
        <MobileNav open={mobileNavOpen} onOpenChange={setMobileNavOpen} />
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {isImpersonating && !bannerHidden && (
            <div className="bg-amber-500 text-amber-950 px-4 py-2 flex items-center justify-between gap-2" data-testid="banner-impersonation">
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4" />
                <span className="text-sm font-medium">
                  Viewing as: {userRole?.impersonatingClientName}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-amber-950 hover:bg-amber-400"
                  onClick={() => setBannerHidden(true)}
                  data-testid="button-hide-impersonation-banner"
                >
                  Hide
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => stopImpersonateMutation.mutate()}
                  disabled={stopImpersonateMutation.isPending}
                  data-testid="button-stop-impersonation"
                >
                  <X className="h-4 w-4 mr-1" />
                  Exit
                </Button>
              </div>
            </div>
          )}
          <header className="ga-ui flex h-[69px] shrink-0 items-center gap-3 border-b border-white/10 bg-[#091927] px-[30px] text-white [&_button:focus-visible]:ring-amber-200 max-[1100px]:px-[22px] max-[760px]:h-[58px] max-[760px]:gap-2 max-[760px]:px-3">
            <Button
              variant="ghost"
              size="icon"
              className="shrink-0 text-white min-[761px]:hidden"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open menu"
              data-testid="button-sidebar-toggle"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <Breadcrumb />
            <div className="mx-auto min-w-0 flex-1 max-w-[850px]">
              <GlobalSearch />
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {/* Below 1024px GlobalAIChat shows its own button. */}
              <Button
                variant="outline"
                className="hidden border-white/30 bg-white/5 text-[13px] text-white lg:inline-flex"
                onClick={() => openAIChat()}
                data-testid="topnav-research-assistant"
              >
                <MessageSquareText className="text-amber-200" />
                Research assistant
              </Button>
              <GlobalAIChat />
              <span className="max-[760px]:hidden">
                <ThemeToggle />
              </span>
              <UserMenu />
            </div>
          </header>
          {/* relative: hidden screen-reader text (sr-only) is absolutely positioned, and without
              this it escapes the scroll area and adds blank space below the whole app. */}
          {/* Start each route with a fresh scroll boundary, even after a long feed. */}
          <main key={location} className="relative min-h-0 flex-1 overflow-auto overscroll-y-contain">
            <ErrorBoundary>
              <AuthenticatedRouter />
            </ErrorBoundary>
          </main>
        </div>
      </div>
    </>
  );
}

function AppContent() {
  const { user, isLoading } = useAuth();
  const [location] = useLocation();

  // Initialize theme from localStorage
  useEffect(() => {
    const savedTheme = localStorage.getItem("theme");
    if (savedTheme === "dark") {
      document.documentElement.classList.add("dark");
    }
  }, []);

  // Public routes - accessible without authentication
  // Pages that render the same whether or not the visitor is signed in.
  // Email links (reset/set password, verify email) belong here too — a
  // signed-in user clicking one used to get a 404.
  const publicPath = location.replace(/\/+$/, "") || "/";
  const alwaysPublic = ["/terms", "/privacy", "/security-privacy", "/demo", "/reset-password", "/set-password", "/verify-email", "/accept-invite"];
  if (location.startsWith("/portal/") || location.startsWith("/brief/") || location.startsWith("/card/") || alwaysPublic.includes(publicPath)) {
    return (
      <Switch>
        <Route path="/portal/:clientSlug/:portalSlug" component={PublicPortal} />
        <Route path="/brief/:uuid" component={BriefPublicPage} />
        <Route path="/card/:token" component={CardPublicPage} />
        <Route path="/terms" component={TermsPage} />
        <Route path="/privacy" component={PrivacyPage} />
        <Route path="/security-privacy" component={SecurityPrivacyPage} />
        <Route path="/demo" component={DemoPage} />
        <Route path="/reset-password" component={ResetPasswordPage} />
        <Route path="/set-password" component={SetPasswordPage} />
        <Route path="/verify-email" component={VerifyEmailPage} />
        <Route path="/accept-invite" component={AcceptInvitePage} />
        <Route component={NotFound} />
      </Switch>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full mx-auto" />
          <p className="text-muted-foreground mt-4">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <Switch>
        <Route path="/">{() => <Redirect to="/login" />}</Route>
        <Route path="/signup" component={ClientSignupPage} />
        <Route path="/verify-email" component={VerifyEmailPage} />
        <Route path="/set-password" component={SetPasswordPage} />
        <Route path="/forgot-password" component={ForgotPasswordPage} />
        <Route path="/reset-password" component={ResetPasswordPage} />
        <Route path="/symbolic-logic-demo" component={SymbolicLogicDemoPage} />
        <Route path="/login" component={LoginPage} />
        <Route path="/portal/:clientSlug/:portalSlug" component={PublicPortal} />
        <Route path="/brief/:uuid" component={BriefPublicPage} />
        <Route path="/terms" component={TermsPage} />
        <Route path="/privacy" component={PrivacyPage} />
        <Route path="/security-privacy" component={SecurityPrivacyPage} />
        <Route path="/demo" component={DemoPage} />
        <Route component={LandingPage} />
      </Switch>
    );
  }

  // Onboarding is full-screen: no rail or top bar while the firm sets up.
  if (location.startsWith("/onboarding")) return <OnboardingPage />;

  return <AuthenticatedLayout />;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <AppContent />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
