import { db } from "./db";
import { eq, desc, and, gte, lte, or, ilike, isNull, count, sql } from "drizzle-orm";
import {
  clients,
  clientUsers,
  superAdmins,
  contacts,
  careerHistory,
  contactConnections,
  newsArticles,
  newsPreferences,
  rssFeeds,
  rssFeedClientAssignments,
  highIntentKeywords,
  newsArticlePortalAssignments,
  committeeMeetingPortalAssignments,
  matters,
  researchDocuments,
  researchConversations,
  researchMessages,
  kbCategories,
  kbArticles,
  kbTooltips,
  securityStatus,
  securityControls,
  clientPortals,
  portalMatterAccess,
  portalTrackedBills,
  portalConversations,
  portalMessages,
  youtubeWatchList,
  trackedBills,
  billChangeHistory,
  billTrackingAlerts,
  clientApplications,
  trackedSocialAccounts,
  socialTrackingKeywords,
  trackedSocialPosts,
  socialEngagementHistory,
  socialKeywordAlerts,
  socialAutoSyncConfig,
  trackedInfluencers,
  influencerPosts,
  favoriteCongressMembers,
  staffers,
  stafferCareerPositions,
  stafferConnections,
  politicalOrganizations,
  platformModules,
  clientModules,
  sportsTeams,
  sportsContacts,
  type Client,
  type InsertClient,
  type ClientUser,
  type InsertClientUser,
  type SuperAdmin,
  type InsertSuperAdmin,
  type Contact,
  type InsertContact,
  type CareerHistory,
  type InsertCareerHistory,
  type ContactConnection,
  type InsertContactConnection,
  type NewsArticle,
  type InsertNewsArticle,
  type NewsPreferences,
  type InsertNewsPreferences,
  type RssFeed,
  type InsertRssFeed,
  type RssFeedClientAssignment,
  type InsertRssFeedClientAssignment,
  type HighIntentKeyword,
  type InsertHighIntentKeyword,
  type NewsArticlePortalAssignment,
  type InsertNewsArticlePortalAssignment,
  type CommitteeMeetingPortalAssignment,
  type InsertCommitteeMeetingPortalAssignment,
  type Matter,
  type InsertMatter,
  type ResearchDocument,
  type InsertResearchDocument,
  type ResearchConversation,
  type InsertResearchConversation,
  type ResearchMessage,
  type InsertResearchMessage,
  type KbCategory,
  type InsertKbCategory,
  type KbArticle,
  type InsertKbArticle,
  type KbTooltip,
  type InsertKbTooltip,
  type SecurityStatus,
  type InsertSecurityStatus,
  type SecurityControl,
  type InsertSecurityControl,
  type ClientPortal,
  type InsertClientPortal,
  type PortalMatterAccess,
  type InsertPortalMatterAccess,
  type PortalTrackedBill,
  type InsertPortalTrackedBill,
  type PortalConversation,
  type InsertPortalConversation,
  type PortalMessage,
  type InsertPortalMessage,
  type YoutubeWatchList,
  type InsertYoutubeWatchList,
  type TrackedBill,
  type InsertTrackedBill,
  type BillChangeHistory,
  type InsertBillChangeHistory,
  type BillTrackingAlert,
  type InsertBillTrackingAlert,
  type ClientApplication,
  type InsertClientApplication,
  type TrackedSocialAccount,
  type InsertTrackedSocialAccount,
  type SocialTrackingKeyword,
  type InsertSocialTrackingKeyword,
  type TrackedSocialPost,
  type InsertTrackedSocialPost,
  type SocialEngagementHistory,
  type InsertSocialEngagementHistory,
  type SocialKeywordAlert,
  type InsertSocialKeywordAlert,
  type SocialAutoSyncConfig,
  type InsertSocialAutoSyncConfig,
  type TrackedInfluencer,
  type InsertTrackedInfluencer,
  type InfluencerPost,
  type InsertInfluencerPost,
  type FavoriteCongressMember,
  type InsertFavoriteCongressMember,
  customers,
  type Customer,
  type InsertCustomer,
  type Staffer,
  type InsertStaffer,
  type StafferCareerPosition,
  type InsertStafferCareerPosition,
  type StafferConnection,
  type InsertStafferConnection,
  type PoliticalOrganization,
  type InsertPoliticalOrganization,
  type PlatformModule,
  type InsertPlatformModule,
  type ClientModule,
  type InsertClientModule,
  type SportsTeam,
  type InsertSportsTeam,
  type SportsContact,
  type InsertSportsContact,
  customerPortalAssignments,
  type CustomerPortalAssignment,
  type InsertCustomerPortalAssignment,
  rankTrackedQueries,
  rankTrackingResults,
  type RankTrackedQuery,
  type InsertRankTrackedQuery,
  type RankTrackingResult,
  type InsertRankTrackingResult,
  stafferBillAssociations,
  marketingIntelligenceData,
  marketingAiRecommendations,
  type StafferBillAssociation,
  type InsertStafferBillAssociation,
  type MarketingIntelligenceData,
  type InsertMarketingIntelligenceData,
  type MarketingAiRecommendation,
  type InsertMarketingAiRecommendation,
} from "@shared/schema";

export type MatterActivity = { docCount: number; conversationCount: number; lastActivityAt: Date | null };

export interface IStorage {
  // Clients
  getClients(): Promise<Client[]>;
  getClient(id: string): Promise<Client | undefined>;
  getClientBySlug(slug: string): Promise<Client | undefined>;
  createClient(client: InsertClient): Promise<Client>;
  updateClient(id: string, client: Partial<InsertClient>): Promise<Client | undefined>;
  deleteClient(id: string): Promise<void>;
  getRecentClients(limit?: number): Promise<Client[]>;

  // Client Users
  getClientUsers(clientId: string): Promise<ClientUser[]>;
  getClientUserByUserId(userId: string): Promise<ClientUser | undefined>;
  createClientUser(clientUser: InsertClientUser): Promise<ClientUser>;
  deleteClientUser(id: string): Promise<void>;

  // Super Admins
  getSuperAdmins(): Promise<SuperAdmin[]>;
  getSuperAdminByUserId(userId: string): Promise<SuperAdmin | undefined>;
  createSuperAdmin(superAdmin: InsertSuperAdmin): Promise<SuperAdmin>;
  deleteSuperAdmin(id: string): Promise<void>;

  // Contacts
  getContacts(clientId: string): Promise<Contact[]>;
  getContact(id: string): Promise<Contact | undefined>;
  createContact(contact: InsertContact): Promise<Contact>;
  updateContact(id: string, contact: Partial<InsertContact>): Promise<Contact | undefined>;
  deleteContact(id: string): Promise<void>;
  getRecentContacts(clientId: string, limit?: number): Promise<Contact[]>;
  getContactsWithHistory(clientId: string): Promise<(Contact & { careerHistory: CareerHistory[] })[]>;

  // Career History
  getCareerHistory(contactId: string): Promise<CareerHistory[]>;
  createCareerHistory(history: InsertCareerHistory): Promise<CareerHistory>;
  deleteCareerHistory(id: string): Promise<void>;

  // Contact Connections
  getContactConnections(contactId: string): Promise<ContactConnection[]>;
  createContactConnection(connection: InsertContactConnection): Promise<ContactConnection>;
  deleteContactConnection(id: string): Promise<void>;

  // News Articles
  getNewsArticles(clientId: string, limit?: number): Promise<NewsArticle[]>;
  getNewsArticle(id: string): Promise<NewsArticle | undefined>;
  createNewsArticle(article: InsertNewsArticle): Promise<NewsArticle>;
  updateNewsArticle(id: string, article: Partial<InsertNewsArticle>): Promise<NewsArticle | undefined>;
  deleteNewsArticle(id: string): Promise<void>;
  getRecentNews(clientId: string, limit?: number): Promise<NewsArticle[]>;

  // Matters (sub-clients)
  getMatters(clientId: string): Promise<Matter[]>;
  getMatterActivity(clientId: string): Promise<Map<string, MatterActivity>>;
  getMatter(id: string): Promise<Matter | undefined>;
  createMatter(matter: InsertMatter): Promise<Matter>;
  updateMatter(id: string, matter: Partial<InsertMatter>): Promise<Matter | undefined>;
  deleteMatter(id: string): Promise<void>;

  // Research Documents
  getResearchDocuments(matterId: string): Promise<ResearchDocument[]>;
  getResearchDocument(id: string): Promise<ResearchDocument | undefined>;
  createResearchDocument(doc: InsertResearchDocument): Promise<ResearchDocument>;
  deleteResearchDocument(id: string): Promise<void>;
  getAllResearchDocumentsForMatter(matterId: string): Promise<ResearchDocument[]>;

  // Research Conversations
  getResearchConversations(matterId: string): Promise<ResearchConversation[]>;
  getResearchConversation(id: string): Promise<ResearchConversation | undefined>;
  createResearchConversation(conv: InsertResearchConversation): Promise<ResearchConversation>;
  deleteResearchConversation(id: string): Promise<void>;

  // Research Messages
  getResearchMessages(conversationId: string): Promise<ResearchMessage[]>;
  createResearchMessage(msg: InsertResearchMessage): Promise<ResearchMessage>;

  // Knowledge Base Categories
  getKbCategories(scope: string): Promise<KbCategory[]>;
  getKbCategory(id: string): Promise<KbCategory | undefined>;
  createKbCategory(category: InsertKbCategory): Promise<KbCategory>;
  updateKbCategory(id: string, category: Partial<InsertKbCategory>): Promise<KbCategory | undefined>;
  deleteKbCategory(id: string): Promise<void>;

  // Knowledge Base Articles
  getKbArticles(scope: string): Promise<KbArticle[]>;
  getKbArticle(id: string): Promise<KbArticle | undefined>;
  getKbArticleBySlug(slug: string, scope: string): Promise<KbArticle | undefined>;
  createKbArticle(article: InsertKbArticle): Promise<KbArticle>;
  updateKbArticle(id: string, article: Partial<InsertKbArticle>): Promise<KbArticle | undefined>;
  deleteKbArticle(id: string): Promise<void>;
  searchKbArticles(scope: string, query: string): Promise<KbArticle[]>;

  // KB Tooltips
  getKbTooltips(scope: string): Promise<KbTooltip[]>;
  getKbTooltipByKey(key: string): Promise<KbTooltip | undefined>;
  createKbTooltip(tooltip: InsertKbTooltip): Promise<KbTooltip>;
  updateKbTooltip(id: string, tooltip: Partial<InsertKbTooltip>): Promise<KbTooltip | undefined>;
  deleteKbTooltip(id: string): Promise<void>;

  // Security Status
  getSecurityStatus(scope: string, clientId?: string): Promise<SecurityStatus | undefined>;
  createSecurityStatus(status: InsertSecurityStatus): Promise<SecurityStatus>;
  updateSecurityStatus(id: string, status: Partial<InsertSecurityStatus>): Promise<SecurityStatus | undefined>;

  // Security Controls
  getSecurityControls(scope: string, clientId?: string): Promise<SecurityControl[]>;
  createSecurityControl(control: InsertSecurityControl): Promise<SecurityControl>;
  updateSecurityControl(id: string, control: Partial<InsertSecurityControl>): Promise<SecurityControl | undefined>;
  deleteSecurityControl(id: string): Promise<void>;

  // Client Portals
  getClientPortals(clientId: string): Promise<ClientPortal[]>;
  getClientPortal(id: string): Promise<ClientPortal | undefined>;
  getClientPortalBySlug(clientId: string, slug: string): Promise<ClientPortal | undefined>;
  createClientPortal(portal: InsertClientPortal): Promise<ClientPortal>;
  updateClientPortal(id: string, portal: Partial<InsertClientPortal>): Promise<ClientPortal | undefined>;
  deleteClientPortal(id: string): Promise<void>;

  // Portal Matter Access
  getPortalMatterAccess(portalId: string): Promise<PortalMatterAccess[]>;
  createPortalMatterAccess(access: InsertPortalMatterAccess): Promise<PortalMatterAccess>;
  deletePortalMatterAccess(id: string): Promise<void>;
  deletePortalMatterAccessByPortal(portalId: string): Promise<void>;

  // Portal Tracked Bills
  getPortalTrackedBills(portalId: string): Promise<PortalTrackedBill[]>;
  getPortalTrackedBillsByBill(trackedBillId: string): Promise<PortalTrackedBill[]>;
  createPortalTrackedBill(data: InsertPortalTrackedBill): Promise<PortalTrackedBill>;
  deletePortalTrackedBill(id: string): Promise<void>;
  deletePortalTrackedBillsByPortal(portalId: string): Promise<void>;

  // YouTube Watch List
  getYoutubeWatchList(clientId: string): Promise<YoutubeWatchList[]>;
  getYoutubeWatchListItem(id: string): Promise<YoutubeWatchList | undefined>;
  getYoutubeWatchListByStatus(clientId: string, status: string): Promise<YoutubeWatchList[]>;
  createYoutubeWatchListItem(item: InsertYoutubeWatchList): Promise<YoutubeWatchList>;
  updateYoutubeWatchListItem(id: string, item: Partial<InsertYoutubeWatchList & { lastCheckedAt: Date }>): Promise<YoutubeWatchList | undefined>;
  deleteYoutubeWatchListItem(id: string): Promise<void>;

  // Tracked Bills
  getTrackedBills(clientId: string): Promise<TrackedBill[]>;
  getAllTrackedBills(): Promise<TrackedBill[]>;
  getTrackedBill(id: string): Promise<TrackedBill | undefined>;
  getTrackedBillByNumber(clientId: string, congress: number, billType: string, billNumber: number): Promise<TrackedBill | undefined>;
  createTrackedBill(bill: InsertTrackedBill): Promise<TrackedBill>;
  updateTrackedBill(id: string, bill: Partial<InsertTrackedBill & { lastSyncedAt: Date }>): Promise<TrackedBill | undefined>;
  deleteTrackedBill(id: string): Promise<void>;

  // Bill Change History
  getBillChangeHistory(trackedBillId: string): Promise<BillChangeHistory[]>;
  getUnreadBillChanges(clientId: string): Promise<(BillChangeHistory & { bill: TrackedBill })[]>;
  createBillChange(change: InsertBillChangeHistory): Promise<BillChangeHistory>;
  markBillChangeAsRead(id: string): Promise<void>;
  markAllBillChangesAsRead(trackedBillId: string): Promise<void>;

  // Bill Tracking Alerts
  getBillTrackingAlert(trackedBillId: string): Promise<BillTrackingAlert | undefined>;
  createBillTrackingAlert(alert: InsertBillTrackingAlert): Promise<BillTrackingAlert>;
  updateBillTrackingAlert(id: string, alert: Partial<InsertBillTrackingAlert>): Promise<BillTrackingAlert | undefined>;
  deleteBillTrackingAlert(trackedBillId: string): Promise<void>;

  // Client Applications
  getClientApplications(): Promise<ClientApplication[]>;
  getClientApplication(id: string): Promise<ClientApplication | undefined>;
  getClientApplicationByEmail(email: string): Promise<ClientApplication | undefined>;
  getClientApplicationByToken(token: string): Promise<ClientApplication | undefined>;
  createClientApplication(app: InsertClientApplication & { emailVerificationToken: string; emailVerificationExpires: Date }): Promise<ClientApplication>;
  updateClientApplication(id: string, app: Partial<ClientApplication>): Promise<ClientApplication | undefined>;
  deleteClientApplication(id: string): Promise<void>;

  // Stats
  getAdminStats(): Promise<{
    totalClients: number;
    activeClients: number;
    totalUsers: number;
    totalContacts: number;
    totalNews: number;
  }>;
  getClientStats(clientId: string): Promise<{
    totalContacts: number;
    highPriorityContacts: number;
    totalNews: number;
    unreadNews: number;
    totalMatters: number;
    trackedBillsCount: number;
  }>;

  // Staffers
  getStaffers(clientId: string): Promise<Staffer[]>;
  searchStaffers(clientId: string, query: {
    q?: string;
    member?: string;
    chamber?: string;
    party?: string;
    state?: string;
    specialty?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ staffers: Staffer[]; total: number }>;
  getStaffer(id: string): Promise<Staffer | undefined>;
  getStaffersByMember(clientId: string, memberName: string): Promise<Staffer[]>;
  getStaffersByOrganization(clientId: string, orgName: string): Promise<Staffer[]>;
  createStaffer(staffer: InsertStaffer): Promise<Staffer>;
  updateStaffer(id: string, staffer: Partial<InsertStaffer>): Promise<Staffer | undefined>;
  deleteStaffer(id: string): Promise<void>;

  // Staffer Career Positions
  getStafferCareerPositions(stafferId: string): Promise<StafferCareerPosition[]>;
  createStafferCareerPosition(position: InsertStafferCareerPosition): Promise<StafferCareerPosition>;
  updateStafferCareerPosition(id: string, position: Partial<InsertStafferCareerPosition>): Promise<StafferCareerPosition | undefined>;
  deleteStafferCareerPosition(id: string): Promise<void>;

  // Staffer Connections
  getStafferConnections(stafferId: string): Promise<StafferConnection[]>;
  createStafferConnection(connection: InsertStafferConnection): Promise<StafferConnection>;
  updateStafferConnection(id: string, connection: Partial<InsertStafferConnection>): Promise<StafferConnection | undefined>;
  deleteStafferConnection(id: string): Promise<void>;

  // Political Organizations
  getPoliticalOrganizations(clientId?: string): Promise<PoliticalOrganization[]>;
  getPoliticalOrganization(id: string, clientId: string): Promise<PoliticalOrganization | undefined>;
  getPoliticalOrganizationByName(name: string, clientId: string): Promise<PoliticalOrganization | undefined>;
  createPoliticalOrganization(org: InsertPoliticalOrganization): Promise<PoliticalOrganization>;
  updatePoliticalOrganization(id: string, clientId: string, org: Partial<InsertPoliticalOrganization>): Promise<PoliticalOrganization | undefined>;
  deletePoliticalOrganization(id: string, clientId: string): Promise<void>;

  // Platform Modules
  getModules(): Promise<PlatformModule[]>;
  getModuleByKey(key: string): Promise<PlatformModule | undefined>;
  createModule(mod: InsertPlatformModule): Promise<PlatformModule>;

  // Client Modules
  getClientModules(clientId: string): Promise<(ClientModule & { module: PlatformModule })[]>;
  enableClientModule(clientId: string, moduleId: string): Promise<ClientModule>;
  disableClientModule(clientId: string, moduleId: string): Promise<void>;
  isModuleEnabled(clientId: string, moduleKey: string): Promise<boolean>;

  // Sports Teams
  getSportsTeams(clientId: string): Promise<SportsTeam[]>;
  getSportsTeam(id: string): Promise<SportsTeam | undefined>;
  createSportsTeam(team: InsertSportsTeam): Promise<SportsTeam>;
  updateSportsTeam(id: string, team: Partial<InsertSportsTeam>): Promise<SportsTeam | undefined>;
  deleteSportsTeam(id: string): Promise<void>;

  // Sports Contacts
  getSportsContact(id: string): Promise<SportsContact | undefined>;
  getSportsContacts(teamId: string): Promise<SportsContact[]>;
  getSportsContactsByClient(clientId: string): Promise<SportsContact[]>;
  createSportsContact(contact: InsertSportsContact): Promise<SportsContact>;
  updateSportsContact(id: string, contact: Partial<InsertSportsContact>): Promise<SportsContact | undefined>;
  deleteSportsContact(id: string): Promise<void>;

  // Customers
  getCustomers(clientId: string): Promise<Customer[]>;
  getCustomer(id: string): Promise<Customer | undefined>;
  getCustomersByMatter(matterId: string): Promise<Customer[]>;
  searchCustomers(clientId: string, query: string): Promise<Customer[]>;
  createCustomer(customer: InsertCustomer): Promise<Customer>;
  updateCustomer(id: string, data: Partial<InsertCustomer>): Promise<Customer | undefined>;
  deleteCustomer(id: string): Promise<void>;
  getCustomerBySourceId(clientId: string, sourceType: string, sourceId: string): Promise<Customer | undefined>;

  // Customer Portal Assignments (many-to-many)
  getCustomerPortalAssignments(customerId: string): Promise<CustomerPortalAssignment[]>;
  getPortalCustomerAssignments(portalId: string): Promise<CustomerPortalAssignment[]>;
  createCustomerPortalAssignment(data: InsertCustomerPortalAssignment): Promise<CustomerPortalAssignment>;
  deleteCustomerPortalAssignment(id: string): Promise<void>;
  deleteCustomerPortalAssignmentByIds(customerId: string, portalId: string): Promise<void>;

  // Rank Tracking
  getRankTrackedQueries(clientId: string): Promise<RankTrackedQuery[]>;
  getRankTrackedQuery(id: string): Promise<RankTrackedQuery | undefined>;
  createRankTrackedQuery(data: InsertRankTrackedQuery): Promise<RankTrackedQuery>;
  updateRankTrackedQuery(id: string, data: Partial<InsertRankTrackedQuery>): Promise<RankTrackedQuery | undefined>;
  deleteRankTrackedQuery(id: string): Promise<void>;
  updateRankTrackedQueryLastChecked(id: string): Promise<void>;
  getRankTrackingResults(queryId: string): Promise<RankTrackingResult[]>;
  createRankTrackingResults(results: InsertRankTrackingResult[]): Promise<RankTrackingResult[]>;

  // Staffer-Bill Associations
  getStafferBillAssociations(clientId: string, filters?: { stafferId?: string; stafferType?: string; trackedBillId?: string }): Promise<StafferBillAssociation[]>;
  getStafferBillAssociation(id: string): Promise<StafferBillAssociation | undefined>;
  createStafferBillAssociation(data: InsertStafferBillAssociation): Promise<StafferBillAssociation>;
  updateStafferBillAssociation(id: string, data: Partial<InsertStafferBillAssociation>): Promise<StafferBillAssociation | undefined>;
  deleteStafferBillAssociation(id: string): Promise<void>;
  getStafferBillsByStaffer(clientId: string, stafferType: string, stafferId: string): Promise<StafferBillAssociation[]>;
  getStafferBillsByBill(clientId: string, trackedBillId: string): Promise<StafferBillAssociation[]>;

  getMarketingData(clientId: string, category?: string): Promise<MarketingIntelligenceData[]>;
  createMarketingData(data: InsertMarketingIntelligenceData): Promise<MarketingIntelligenceData>;
  updateMarketingData(id: string, data: Partial<InsertMarketingIntelligenceData>): Promise<MarketingIntelligenceData | undefined>;
  deleteMarketingData(id: string): Promise<void>;

  getMarketingRecommendations(clientId: string): Promise<MarketingAiRecommendation[]>;
  createMarketingRecommendation(data: InsertMarketingAiRecommendation): Promise<MarketingAiRecommendation>;
  updateMarketingRecommendation(id: string, data: Partial<InsertMarketingAiRecommendation>): Promise<MarketingAiRecommendation | undefined>;
  deleteMarketingRecommendation(id: string): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  // Clients
  async getClients(): Promise<Client[]> {
    return db.select().from(clients).orderBy(desc(clients.createdAt));
  }

  async getClient(id: string): Promise<Client | undefined> {
    const [client] = await db.select().from(clients).where(eq(clients.id, id));
    return client;
  }

  async getClientBySlug(slug: string): Promise<Client | undefined> {
    const [client] = await db.select().from(clients).where(eq(clients.slug, slug));
    return client;
  }

  async createClient(client: InsertClient): Promise<Client> {
    const [newClient] = await db.insert(clients).values(client).returning();
    return newClient;
  }

  async updateClient(id: string, client: Partial<InsertClient>): Promise<Client | undefined> {
    const [updated] = await db
      .update(clients)
      .set({ ...client, updatedAt: new Date() })
      .where(eq(clients.id, id))
      .returning();
    return updated;
  }

  // Deleting a firm removes everything the firm owns, in one transaction:
  // first rows keyed by its briefs, contacts and portals, then every table with
  // a client_id column (found at run time so new tables are covered), with
  // tables that others reference going last, then the firm itself. Without
  // this, client_modules and client_profiles block the delete (500), and
  // tables without a foreign key would be left as orphans. User accounts stay;
  // only their membership in the firm (client_users) goes.
  async deleteClient(id: string): Promise<void> {
    await db.transaction(async (tx) => {
      const byParent: Array<[string, string, string]> = [
        ["brief_sources", "brief_id", "briefs"],
        ["brief_views", "brief_id", "briefs"],
        ["career_history", "contact_id", "contacts"],
        ["contact_connections", "contact_id", "contacts"],
        ["customer_portal_assignments", "portal_id", "client_portals"],
        ["portal_conversations", "portal_id", "client_portals"],
        ["portal_matter_access", "portal_id", "client_portals"],
        ["portal_tracked_bills", "portal_id", "client_portals"],
      ];
      for (const [table, column, parent] of byParent) {
        await tx.execute(sql`
          delete from ${sql.identifier(table)}
          where ${sql.identifier(column)}::text in (select id::text from ${sql.identifier(parent)} where client_id::text = ${id})
        `);
      }

      const { rows } = await tx.execute(sql`
        select c.table_name as name,
          exists (
            select 1 from pg_constraint k
            where k.contype = 'f' and k.confrelid = format('public.%I', c.table_name)::regclass
          ) as referenced
        from information_schema.columns c
        join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
        where c.table_schema = 'public' and c.column_name = 'client_id' and t.table_type = 'BASE TABLE'
      `);
      const tables = (rows as Array<{ name: string; referenced: boolean }>).sort(
        (a, b) => Number(a.referenced) - Number(b.referenced) || a.name.localeCompare(b.name),
      );
      for (const t of tables) {
        await tx.execute(sql`delete from ${sql.identifier(t.name)} where client_id::text = ${id}`);
      }
      await tx.delete(clients).where(eq(clients.id, id));
    });
  }

  async getRecentClients(limit = 5): Promise<Client[]> {
    return db.select().from(clients).orderBy(desc(clients.createdAt)).limit(limit);
  }

  // Client Users
  async getClientUsers(clientId: string): Promise<ClientUser[]> {
    return db.select().from(clientUsers).where(eq(clientUsers.clientId, clientId));
  }

  async getClientUserByUserId(userId: string): Promise<ClientUser | undefined> {
    const [clientUser] = await db.select().from(clientUsers).where(eq(clientUsers.userId, userId));
    return clientUser;
  }

  async createClientUser(clientUser: InsertClientUser): Promise<ClientUser> {
    const [newClientUser] = await db.insert(clientUsers).values(clientUser).returning();
    return newClientUser;
  }

  async deleteClientUser(id: string): Promise<void> {
    await db.delete(clientUsers).where(eq(clientUsers.id, id));
  }

  // Super Admins
  async getSuperAdmins(): Promise<SuperAdmin[]> {
    return db.select().from(superAdmins);
  }

  async getSuperAdminByUserId(userId: string): Promise<SuperAdmin | undefined> {
    const [superAdmin] = await db.select().from(superAdmins).where(eq(superAdmins.userId, userId));
    return superAdmin;
  }

  async createSuperAdmin(superAdmin: InsertSuperAdmin): Promise<SuperAdmin> {
    const [newSuperAdmin] = await db.insert(superAdmins).values(superAdmin).returning();
    return newSuperAdmin;
  }

  async deleteSuperAdmin(id: string): Promise<void> {
    await db.delete(superAdmins).where(eq(superAdmins.id, id));
  }

  // Contacts
  async getContacts(clientId: string): Promise<Contact[]> {
    return db.select().from(contacts).where(eq(contacts.clientId, clientId)).orderBy(desc(contacts.updatedAt));
  }

  async getContact(id: string): Promise<Contact | undefined> {
    const [contact] = await db.select().from(contacts).where(eq(contacts.id, id));
    return contact;
  }

  async createContact(contact: InsertContact): Promise<Contact> {
    const [newContact] = await db.insert(contacts).values(contact).returning();
    return newContact;
  }

  async updateContact(id: string, contact: Partial<InsertContact>): Promise<Contact | undefined> {
    const [updated] = await db
      .update(contacts)
      .set({ ...contact, updatedAt: new Date() })
      .where(eq(contacts.id, id))
      .returning();
    return updated;
  }

  async deleteContact(id: string): Promise<void> {
    await db.delete(contacts).where(eq(contacts.id, id));
  }

  async getRecentContacts(clientId: string, limit = 5): Promise<Contact[]> {
    return db
      .select()
      .from(contacts)
      .where(eq(contacts.clientId, clientId))
      .orderBy(desc(contacts.updatedAt))
      .limit(limit);
  }

  async getContactsWithHistory(clientId: string): Promise<(Contact & { careerHistory: CareerHistory[] })[]> {
    const allContacts = await this.getContacts(clientId);
    const result = await Promise.all(
      allContacts.map(async (contact) => {
        const history = await this.getCareerHistory(contact.id);
        return { ...contact, careerHistory: history };
      })
    );
    return result;
  }

  // Career History
  async getCareerHistory(contactId: string): Promise<CareerHistory[]> {
    return db
      .select()
      .from(careerHistory)
      .where(eq(careerHistory.contactId, contactId))
      .orderBy(desc(careerHistory.startYear));
  }

  async createCareerHistory(history: InsertCareerHistory): Promise<CareerHistory> {
    const [newHistory] = await db.insert(careerHistory).values(history).returning();
    return newHistory;
  }

  async deleteCareerHistory(id: string): Promise<void> {
    await db.delete(careerHistory).where(eq(careerHistory.id, id));
  }

  // Contact Connections
  async getContactConnections(contactId: string): Promise<ContactConnection[]> {
    return db.select().from(contactConnections).where(eq(contactConnections.contactId, contactId));
  }

  async createContactConnection(connection: InsertContactConnection): Promise<ContactConnection> {
    const [newConnection] = await db.insert(contactConnections).values(connection).returning();
    return newConnection;
  }

  async deleteContactConnection(id: string): Promise<void> {
    await db.delete(contactConnections).where(eq(contactConnections.id, id));
  }

  // News Articles
  // Most recent first, capped: the hourly feed adds ~200 articles a day per
  // firm, and every caller only needs recent news.
  async getNewsArticles(clientId: string, limit = 1000): Promise<NewsArticle[]> {
    return db
      .select()
      .from(newsArticles)
      .where(eq(newsArticles.clientId, clientId))
      .orderBy(desc(newsArticles.createdAt))
      .limit(limit);
  }

  async getNewsArticle(id: string): Promise<NewsArticle | undefined> {
    const [article] = await db.select().from(newsArticles).where(eq(newsArticles.id, id));
    return article;
  }

  async createNewsArticle(article: InsertNewsArticle): Promise<NewsArticle> {
    const [newArticle] = await db.insert(newsArticles).values(article).returning();
    return newArticle;
  }

  async updateNewsArticle(id: string, article: Partial<InsertNewsArticle>): Promise<NewsArticle | undefined> {
    const [updated] = await db.update(newsArticles).set(article).where(eq(newsArticles.id, id)).returning();
    return updated;
  }

  async deleteNewsArticle(id: string): Promise<void> {
    await db.delete(newsArticles).where(eq(newsArticles.id, id));
  }

  async getRecentNews(clientId: string, limit = 5): Promise<NewsArticle[]> {
    return db
      .select()
      .from(newsArticles)
      .where(eq(newsArticles.clientId, clientId))
      .orderBy(desc(newsArticles.createdAt))
      .limit(limit);
  }

  // Stats
  // Counts only — never load whole tables to count them. news_articles has
  // 100k+ rows (~190 MB); selecting them all ran the 512 MB instance out of
  // memory on a super-admin login (Nov 29 2026).
  async getAdminStats() {
    // One statement, so each total and its subset come from the same snapshot.
    const { rows } = await db.execute(sql`
      select
        (select count(*) from ${clients})::int as "totalClients",
        (select count(*) from ${clients} where ${clients.isActive})::int as "activeClients",
        (select count(*) from ${clientUsers})::int as "totalUsers",
        (select count(*) from ${contacts})::int as "totalContacts",
        (select count(*) from ${newsArticles})::int as "totalNews"
    `);
    return rows[0] as {
      totalClients: number;
      activeClients: number;
      totalUsers: number;
      totalContacts: number;
      totalNews: number;
    };
  }

  async getClientStats(clientId: string) {
    const [[c], [n], [m], [b]] = await Promise.all([
      db
        .select({
          total: count(),
          high: sql<number>`(count(*) filter (where ${contacts.priority} >= 4))::int`,
        })
        .from(contacts)
        .where(eq(contacts.clientId, clientId)),
      db
        .select({
          total: count(),
          unread: sql<number>`(count(*) filter (where ${newsArticles.isRead} is not true))::int`,
        })
        .from(newsArticles)
        .where(eq(newsArticles.clientId, clientId)),
      db.select({ n: count() }).from(matters).where(eq(matters.clientId, clientId)),
      db.select({ n: count() }).from(trackedBills).where(eq(trackedBills.clientId, clientId)),
    ]);
    return {
      totalContacts: c.total,
      highPriorityContacts: c.high,
      totalNews: n.total,
      unreadNews: n.unread,
      totalMatters: m.n,
      trackedBillsCount: b.n,
    };
  }

  // Matters (sub-clients)
  async getMatters(clientId: string): Promise<Matter[]> {
    return db.select().from(matters).where(eq(matters.clientId, clientId)).orderBy(desc(matters.updatedAt));
  }

  // Per-project counts for the Research Projects list: documents,
  // conversations, and the newest thing anyone added or asked.
  async getMatterActivity(clientId: string): Promise<Map<string, MatterActivity>> {
    const [docRows, convRows, msgRows] = await Promise.all([
      db
        .select({
          matterId: researchDocuments.matterId,
          n: count(),
          last: sql<string | null>`max(${researchDocuments.createdAt})`,
        })
        .from(researchDocuments)
        .where(eq(researchDocuments.clientId, clientId))
        .groupBy(researchDocuments.matterId),
      db
        .select({
          matterId: researchConversations.matterId,
          n: count(),
          last: sql<string | null>`max(${researchConversations.createdAt})`,
        })
        .from(researchConversations)
        .where(eq(researchConversations.clientId, clientId))
        .groupBy(researchConversations.matterId),
      db
        .select({
          matterId: researchConversations.matterId,
          last: sql<string | null>`max(${researchMessages.createdAt})`,
        })
        .from(researchMessages)
        .innerJoin(researchConversations, eq(researchMessages.conversationId, researchConversations.id))
        .where(eq(researchConversations.clientId, clientId))
        .groupBy(researchConversations.matterId),
    ]);
    const out = new Map<string, MatterActivity>();
    const entry = (id: string) => {
      let e = out.get(id);
      if (!e) {
        e = { docCount: 0, conversationCount: 0, lastActivityAt: null };
        out.set(id, e);
      }
      return e;
    };
    const bump = (e: MatterActivity, last: string | null) => {
      if (!last) return;
      const t = new Date(last);
      if (!e.lastActivityAt || t > e.lastActivityAt) e.lastActivityAt = t;
    };
    for (const r of docRows) {
      const e = entry(r.matterId);
      e.docCount = Number(r.n);
      bump(e, r.last);
    }
    for (const r of convRows) {
      const e = entry(r.matterId);
      e.conversationCount = Number(r.n);
      bump(e, r.last);
    }
    for (const r of msgRows) bump(entry(r.matterId), r.last);
    return out;
  }

  async getMatter(id: string): Promise<Matter | undefined> {
    const [matter] = await db.select().from(matters).where(eq(matters.id, id));
    return matter;
  }

  async createMatter(matter: InsertMatter): Promise<Matter> {
    const [newMatter] = await db.insert(matters).values(matter).returning();
    return newMatter;
  }

  async updateMatter(id: string, matter: Partial<InsertMatter>): Promise<Matter | undefined> {
    const [updated] = await db
      .update(matters)
      .set({ ...matter, updatedAt: new Date() })
      .where(eq(matters.id, id))
      .returning();
    return updated;
  }

  async deleteMatter(id: string): Promise<void> {
    // Messages hang off conversations, so clear them first or they're orphaned.
    await db
      .delete(researchMessages)
      .where(
        sql`${researchMessages.conversationId} in (select ${researchConversations.id} from ${researchConversations} where ${researchConversations.matterId} = ${id})`,
      );
    await db.delete(researchDocuments).where(eq(researchDocuments.matterId, id));
    await db.delete(researchConversations).where(eq(researchConversations.matterId, id));
    await db.delete(matters).where(eq(matters.id, id));
  }

  // Research Documents
  async getResearchDocuments(matterId: string): Promise<ResearchDocument[]> {
    return db.select().from(researchDocuments).where(eq(researchDocuments.matterId, matterId)).orderBy(desc(researchDocuments.createdAt));
  }

  async getResearchDocument(id: string): Promise<ResearchDocument | undefined> {
    const [doc] = await db.select().from(researchDocuments).where(eq(researchDocuments.id, id));
    return doc;
  }

  async createResearchDocument(doc: InsertResearchDocument): Promise<ResearchDocument> {
    const [newDoc] = await db.insert(researchDocuments).values(doc).returning();
    return newDoc;
  }

  async deleteResearchDocument(id: string): Promise<void> {
    await db.delete(researchDocuments).where(eq(researchDocuments.id, id));
  }

  async getAllResearchDocumentsForMatter(matterId: string): Promise<ResearchDocument[]> {
    return db.select().from(researchDocuments).where(eq(researchDocuments.matterId, matterId));
  }

  // Research Conversations
  async getResearchConversations(matterId: string): Promise<ResearchConversation[]> {
    return db.select().from(researchConversations).where(eq(researchConversations.matterId, matterId)).orderBy(desc(researchConversations.createdAt));
  }

  async getResearchConversation(id: string): Promise<ResearchConversation | undefined> {
    const [conv] = await db.select().from(researchConversations).where(eq(researchConversations.id, id));
    return conv;
  }

  async createResearchConversation(conv: InsertResearchConversation): Promise<ResearchConversation> {
    const [newConv] = await db.insert(researchConversations).values(conv).returning();
    return newConv;
  }

  async deleteResearchConversation(id: string): Promise<void> {
    await db.delete(researchMessages).where(eq(researchMessages.conversationId, id));
    await db.delete(researchConversations).where(eq(researchConversations.id, id));
  }

  // Research Messages
  async getResearchMessages(conversationId: string): Promise<ResearchMessage[]> {
    return db.select().from(researchMessages).where(eq(researchMessages.conversationId, conversationId)).orderBy(researchMessages.createdAt);
  }

  async createResearchMessage(msg: InsertResearchMessage): Promise<ResearchMessage> {
    const [newMsg] = await db.insert(researchMessages).values(msg).returning();
    return newMsg;
  }

  // Knowledge Base Categories
  async getKbCategories(scope: string): Promise<KbCategory[]> {
    return db.select().from(kbCategories).where(eq(kbCategories.scope, scope)).orderBy(kbCategories.sortOrder);
  }

  async getKbCategory(id: string): Promise<KbCategory | undefined> {
    const [category] = await db.select().from(kbCategories).where(eq(kbCategories.id, id));
    return category;
  }

  async createKbCategory(category: InsertKbCategory): Promise<KbCategory> {
    const [newCategory] = await db.insert(kbCategories).values(category).returning();
    return newCategory;
  }

  async updateKbCategory(id: string, category: Partial<InsertKbCategory>): Promise<KbCategory | undefined> {
    const [updated] = await db.update(kbCategories).set(category).where(eq(kbCategories.id, id)).returning();
    return updated;
  }

  async deleteKbCategory(id: string): Promise<void> {
    await db.delete(kbCategories).where(eq(kbCategories.id, id));
  }

  // Knowledge Base Articles
  async getKbArticles(scope: string): Promise<KbArticle[]> {
    return db.select().from(kbArticles).where(eq(kbArticles.scope, scope)).orderBy(desc(kbArticles.updatedAt));
  }

  async getKbArticle(id: string): Promise<KbArticle | undefined> {
    const [article] = await db.select().from(kbArticles).where(eq(kbArticles.id, id));
    return article;
  }

  async getKbArticleBySlug(slug: string, scope: string): Promise<KbArticle | undefined> {
    const [article] = await db.select().from(kbArticles).where(and(eq(kbArticles.slug, slug), eq(kbArticles.scope, scope)));
    return article;
  }

  async createKbArticle(article: InsertKbArticle): Promise<KbArticle> {
    const [newArticle] = await db.insert(kbArticles).values(article).returning();
    return newArticle;
  }

  async updateKbArticle(id: string, article: Partial<InsertKbArticle>): Promise<KbArticle | undefined> {
    const [updated] = await db.update(kbArticles).set({ ...article, updatedAt: new Date() }).where(eq(kbArticles.id, id)).returning();
    return updated;
  }

  async deleteKbArticle(id: string): Promise<void> {
    await db.delete(kbArticles).where(eq(kbArticles.id, id));
  }

  async searchKbArticles(scope: string, query: string): Promise<KbArticle[]> {
    return db.select().from(kbArticles).where(
      and(
        eq(kbArticles.scope, scope),
        eq(kbArticles.isPublished, true),
        or(
          ilike(kbArticles.title, `%${query}%`),
          ilike(kbArticles.summary, `%${query}%`),
          ilike(kbArticles.content, `%${query}%`)
        )
      )
    ).orderBy(desc(kbArticles.updatedAt));
  }

  // KB Tooltips
  async getKbTooltips(scope: string): Promise<KbTooltip[]> {
    return db.select().from(kbTooltips).where(eq(kbTooltips.scope, scope));
  }

  async getKbTooltipByKey(key: string): Promise<KbTooltip | undefined> {
    const [tooltip] = await db.select().from(kbTooltips).where(eq(kbTooltips.key, key));
    return tooltip;
  }

  async createKbTooltip(tooltip: InsertKbTooltip): Promise<KbTooltip> {
    const [newTooltip] = await db.insert(kbTooltips).values(tooltip).returning();
    return newTooltip;
  }

  async updateKbTooltip(id: string, tooltip: Partial<InsertKbTooltip>): Promise<KbTooltip | undefined> {
    const [updated] = await db.update(kbTooltips).set(tooltip).where(eq(kbTooltips.id, id)).returning();
    return updated;
  }

  async deleteKbTooltip(id: string): Promise<void> {
    await db.delete(kbTooltips).where(eq(kbTooltips.id, id));
  }

  // Security Status
  async getSecurityStatus(scope: string, clientId?: string): Promise<SecurityStatus | undefined> {
    if (scope === 'owner') {
      const [status] = await db.select().from(securityStatus).where(eq(securityStatus.scope, 'owner'));
      return status;
    }
    const [status] = await db.select().from(securityStatus).where(
      and(eq(securityStatus.scope, 'client'), eq(securityStatus.clientId, clientId!))
    );
    return status;
  }

  async createSecurityStatus(status: InsertSecurityStatus): Promise<SecurityStatus> {
    const [newStatus] = await db.insert(securityStatus).values(status).returning();
    return newStatus;
  }

  async updateSecurityStatus(id: string, status: Partial<InsertSecurityStatus>): Promise<SecurityStatus | undefined> {
    const [updated] = await db.update(securityStatus).set({ ...status, updatedAt: new Date() }).where(eq(securityStatus.id, id)).returning();
    return updated;
  }

  // Security Controls
  async getSecurityControls(scope: string, clientId?: string): Promise<SecurityControl[]> {
    if (scope === 'owner') {
      return db.select().from(securityControls).where(eq(securityControls.scope, 'owner'));
    }
    return db.select().from(securityControls).where(
      and(eq(securityControls.scope, 'client'), eq(securityControls.clientId, clientId!))
    );
  }

  async createSecurityControl(control: InsertSecurityControl): Promise<SecurityControl> {
    const [newControl] = await db.insert(securityControls).values(control).returning();
    return newControl;
  }

  async updateSecurityControl(id: string, control: Partial<InsertSecurityControl>): Promise<SecurityControl | undefined> {
    const [updated] = await db.update(securityControls).set(control).where(eq(securityControls.id, id)).returning();
    return updated;
  }

  async deleteSecurityControl(id: string): Promise<void> {
    await db.delete(securityControls).where(eq(securityControls.id, id));
  }

  // Client Portals
  async getClientPortals(clientId: string): Promise<ClientPortal[]> {
    return db.select().from(clientPortals).where(eq(clientPortals.clientId, clientId)).orderBy(desc(clientPortals.createdAt));
  }

  async getClientPortal(id: string): Promise<ClientPortal | undefined> {
    const [portal] = await db.select().from(clientPortals).where(eq(clientPortals.id, id));
    return portal;
  }

  async getClientPortalBySlug(clientId: string, slug: string): Promise<ClientPortal | undefined> {
    const [portal] = await db.select().from(clientPortals).where(
      and(eq(clientPortals.clientId, clientId), eq(clientPortals.slug, slug))
    );
    return portal;
  }

  async createClientPortal(portal: InsertClientPortal): Promise<ClientPortal> {
    const [newPortal] = await db.insert(clientPortals).values(portal).returning();
    return newPortal;
  }

  async updateClientPortal(id: string, portal: Partial<InsertClientPortal>): Promise<ClientPortal | undefined> {
    const [updated] = await db.update(clientPortals).set({ ...portal, updatedAt: new Date() }).where(eq(clientPortals.id, id)).returning();
    return updated;
  }

  async deleteClientPortal(id: string): Promise<void> {
    await db.delete(portalMatterAccess).where(eq(portalMatterAccess.portalId, id));
    await db.delete(clientPortals).where(eq(clientPortals.id, id));
  }

  // Portal Matter Access
  async getPortalMatterAccess(portalId: string): Promise<PortalMatterAccess[]> {
    return db.select().from(portalMatterAccess).where(eq(portalMatterAccess.portalId, portalId));
  }

  async createPortalMatterAccess(access: InsertPortalMatterAccess): Promise<PortalMatterAccess> {
    const [newAccess] = await db.insert(portalMatterAccess).values(access).returning();
    return newAccess;
  }

  async deletePortalMatterAccess(id: string): Promise<void> {
    await db.delete(portalMatterAccess).where(eq(portalMatterAccess.id, id));
  }

  async deletePortalMatterAccessByPortal(portalId: string): Promise<void> {
    await db.delete(portalMatterAccess).where(eq(portalMatterAccess.portalId, portalId));
  }

  // Portal Tracked Bills
  async getPortalTrackedBills(portalId: string): Promise<PortalTrackedBill[]> {
    return db.select().from(portalTrackedBills).where(eq(portalTrackedBills.portalId, portalId));
  }

  async getPortalTrackedBillsByBill(trackedBillId: string): Promise<PortalTrackedBill[]> {
    return db.select().from(portalTrackedBills).where(eq(portalTrackedBills.trackedBillId, trackedBillId));
  }

  async createPortalTrackedBill(data: InsertPortalTrackedBill): Promise<PortalTrackedBill> {
    const [result] = await db.insert(portalTrackedBills).values(data).returning();
    return result;
  }

  async deletePortalTrackedBill(id: string): Promise<void> {
    await db.delete(portalTrackedBills).where(eq(portalTrackedBills.id, id));
  }

  async deletePortalTrackedBillsByPortal(portalId: string): Promise<void> {
    await db.delete(portalTrackedBills).where(eq(portalTrackedBills.portalId, portalId));
  }

  // Portal Conversations (for Firm's Client AI chat)
  async getPortalConversations(portalId: string): Promise<PortalConversation[]> {
    return db.select().from(portalConversations).where(eq(portalConversations.portalId, portalId)).orderBy(desc(portalConversations.updatedAt));
  }

  async getPortalConversation(id: string): Promise<PortalConversation | undefined> {
    const [conv] = await db.select().from(portalConversations).where(eq(portalConversations.id, id));
    return conv;
  }

  async createPortalConversation(conv: InsertPortalConversation): Promise<PortalConversation> {
    const [newConv] = await db.insert(portalConversations).values(conv).returning();
    return newConv;
  }

  async updatePortalConversation(id: string, data: Partial<InsertPortalConversation>): Promise<PortalConversation | undefined> {
    const [updated] = await db.update(portalConversations).set({ ...data, updatedAt: new Date() }).where(eq(portalConversations.id, id)).returning();
    return updated;
  }

  async deletePortalConversation(id: string): Promise<void> {
    await db.delete(portalMessages).where(eq(portalMessages.conversationId, id));
    await db.delete(portalConversations).where(eq(portalConversations.id, id));
  }

  // Portal Messages
  async getPortalMessages(conversationId: string): Promise<PortalMessage[]> {
    return db.select().from(portalMessages).where(eq(portalMessages.conversationId, conversationId)).orderBy(portalMessages.createdAt);
  }

  async createPortalMessage(msg: InsertPortalMessage): Promise<PortalMessage> {
    const [newMsg] = await db.insert(portalMessages).values(msg).returning();
    return newMsg;
  }

  // YouTube Watch List
  async getYoutubeWatchList(clientId: string): Promise<YoutubeWatchList[]> {
    return db.select().from(youtubeWatchList).where(eq(youtubeWatchList.clientId, clientId)).orderBy(desc(youtubeWatchList.createdAt));
  }

  async getYoutubeWatchListItem(id: string): Promise<YoutubeWatchList | undefined> {
    const [item] = await db.select().from(youtubeWatchList).where(eq(youtubeWatchList.id, id));
    return item;
  }

  async getYoutubeWatchListByStatus(clientId: string, status: string): Promise<YoutubeWatchList[]> {
    return db.select().from(youtubeWatchList).where(and(eq(youtubeWatchList.clientId, clientId), eq(youtubeWatchList.status, status)));
  }

  async createYoutubeWatchListItem(item: InsertYoutubeWatchList): Promise<YoutubeWatchList> {
    const [newItem] = await db.insert(youtubeWatchList).values(item).returning();
    return newItem;
  }

  async updateYoutubeWatchListItem(id: string, item: Partial<InsertYoutubeWatchList & { lastCheckedAt: Date }>): Promise<YoutubeWatchList | undefined> {
    const [updated] = await db.update(youtubeWatchList).set(item).where(eq(youtubeWatchList.id, id)).returning();
    return updated;
  }

  async deleteYoutubeWatchListItem(id: string): Promise<void> {
    await db.delete(youtubeWatchList).where(eq(youtubeWatchList.id, id));
  }

  // Tracked Bills
  async getTrackedBills(clientId: string): Promise<TrackedBill[]> {
    return db.select().from(trackedBills).where(eq(trackedBills.clientId, clientId)).orderBy(desc(trackedBills.createdAt));
  }

  async getAllTrackedBills(): Promise<TrackedBill[]> {
    return db.select().from(trackedBills).orderBy(desc(trackedBills.createdAt));
  }

  async getTrackedBill(id: string): Promise<TrackedBill | undefined> {
    const [bill] = await db.select().from(trackedBills).where(eq(trackedBills.id, id));
    return bill;
  }

  async getTrackedBillByNumber(clientId: string, congress: number, billType: string, billNumber: number): Promise<TrackedBill | undefined> {
    const [bill] = await db.select().from(trackedBills).where(
      and(
        eq(trackedBills.clientId, clientId),
        eq(trackedBills.congress, congress),
        eq(trackedBills.billType, billType),
        eq(trackedBills.billNumber, billNumber)
      )
    );
    return bill;
  }

  async createTrackedBill(bill: InsertTrackedBill): Promise<TrackedBill> {
    const [newBill] = await db.insert(trackedBills).values(bill).returning();
    return newBill;
  }

  async updateTrackedBill(id: string, bill: Partial<InsertTrackedBill & { lastSyncedAt: Date }>): Promise<TrackedBill | undefined> {
    const [updated] = await db.update(trackedBills).set(bill).where(eq(trackedBills.id, id)).returning();
    return updated;
  }

  async deleteTrackedBill(id: string): Promise<void> {
    await db.delete(trackedBills).where(eq(trackedBills.id, id));
  }

  // Client Applications
  async getClientApplications(): Promise<ClientApplication[]> {
    return db.select().from(clientApplications).orderBy(desc(clientApplications.createdAt));
  }

  async getClientApplication(id: string): Promise<ClientApplication | undefined> {
    const [app] = await db.select().from(clientApplications).where(eq(clientApplications.id, id));
    return app;
  }

  async getClientApplicationByEmail(email: string): Promise<ClientApplication | undefined> {
    const [app] = await db.select().from(clientApplications).where(eq(clientApplications.email, email));
    return app;
  }

  async getClientApplicationByToken(token: string): Promise<ClientApplication | undefined> {
    const [app] = await db.select().from(clientApplications).where(eq(clientApplications.emailVerificationToken, token));
    return app;
  }

  async createClientApplication(app: InsertClientApplication & { emailVerificationToken: string; emailVerificationExpires: Date }): Promise<ClientApplication> {
    const [newApp] = await db.insert(clientApplications).values(app).returning();
    return newApp;
  }

  async updateClientApplication(id: string, app: Partial<ClientApplication>): Promise<ClientApplication | undefined> {
    const [updated] = await db.update(clientApplications).set({ ...app, updatedAt: new Date() }).where(eq(clientApplications.id, id)).returning();
    return updated;
  }

  async deleteClientApplication(id: string): Promise<void> {
    await db.delete(clientApplications).where(eq(clientApplications.id, id));
  }

  // Bill Change History
  async getBillChangeHistory(trackedBillId: string): Promise<BillChangeHistory[]> {
    return db.select().from(billChangeHistory).where(eq(billChangeHistory.trackedBillId, trackedBillId)).orderBy(desc(billChangeHistory.detectedAt));
  }

  async getUnreadBillChanges(clientId: string): Promise<(BillChangeHistory & { bill: TrackedBill })[]> {
    const bills = await db.select().from(trackedBills).where(eq(trackedBills.clientId, clientId));
    const billIds = bills.map(b => b.id);
    if (billIds.length === 0) return [];

    const changes = await db.select().from(billChangeHistory)
      .where(and(
        eq(billChangeHistory.isRead, false),
        or(...billIds.map(id => eq(billChangeHistory.trackedBillId, id)))
      ))
      .orderBy(desc(billChangeHistory.detectedAt));

    return changes.map(change => {
      const bill = bills.find(b => b.id === change.trackedBillId)!;
      return { ...change, bill };
    });
  }

  async createBillChange(change: InsertBillChangeHistory): Promise<BillChangeHistory> {
    const [newChange] = await db.insert(billChangeHistory).values(change).returning();
    return newChange;
  }

  async markBillChangeAsRead(id: string): Promise<void> {
    await db.update(billChangeHistory).set({ isRead: true }).where(eq(billChangeHistory.id, id));
  }

  async markAllBillChangesAsRead(trackedBillId: string): Promise<void> {
    await db.update(billChangeHistory).set({ isRead: true }).where(eq(billChangeHistory.trackedBillId, trackedBillId));
  }

  // Bill Tracking Alerts
  async getBillTrackingAlert(trackedBillId: string): Promise<BillTrackingAlert | undefined> {
    const [alert] = await db.select().from(billTrackingAlerts).where(eq(billTrackingAlerts.trackedBillId, trackedBillId));
    return alert;
  }

  async createBillTrackingAlert(alert: InsertBillTrackingAlert): Promise<BillTrackingAlert> {
    const [newAlert] = await db.insert(billTrackingAlerts).values(alert).returning();
    return newAlert;
  }

  async updateBillTrackingAlert(id: string, alert: Partial<InsertBillTrackingAlert>): Promise<BillTrackingAlert | undefined> {
    const [updated] = await db.update(billTrackingAlerts).set(alert).where(eq(billTrackingAlerts.id, id)).returning();
    return updated;
  }

  async deleteBillTrackingAlert(trackedBillId: string): Promise<void> {
    await db.delete(billTrackingAlerts).where(eq(billTrackingAlerts.trackedBillId, trackedBillId));
  }

  // Social Tracking - Accounts
  async getTrackedSocialAccounts(clientId: string): Promise<TrackedSocialAccount[]> {
    return db.select().from(trackedSocialAccounts).where(eq(trackedSocialAccounts.clientId, clientId)).orderBy(desc(trackedSocialAccounts.createdAt));
  }

  async getTrackedSocialAccount(id: string): Promise<TrackedSocialAccount | undefined> {
    const [account] = await db.select().from(trackedSocialAccounts).where(eq(trackedSocialAccounts.id, id));
    return account;
  }

  async createTrackedSocialAccount(account: InsertTrackedSocialAccount): Promise<TrackedSocialAccount> {
    const [newAccount] = await db.insert(trackedSocialAccounts).values(account).returning();
    return newAccount;
  }

  async updateTrackedSocialAccount(id: string, account: Partial<InsertTrackedSocialAccount>): Promise<TrackedSocialAccount | undefined> {
    const [updated] = await db.update(trackedSocialAccounts).set({ ...account, updatedAt: new Date() }).where(eq(trackedSocialAccounts.id, id)).returning();
    return updated;
  }

  async deleteTrackedSocialAccount(id: string): Promise<void> {
    await db.delete(trackedSocialAccounts).where(eq(trackedSocialAccounts.id, id));
  }

  // Social Tracking - Keywords
  async getSocialTrackingKeywords(clientId: string): Promise<SocialTrackingKeyword[]> {
    return db.select().from(socialTrackingKeywords).where(eq(socialTrackingKeywords.clientId, clientId)).orderBy(desc(socialTrackingKeywords.createdAt));
  }

  async getSocialTrackingKeywordsForAccount(accountId: string): Promise<SocialTrackingKeyword[]> {
    return db.select().from(socialTrackingKeywords).where(eq(socialTrackingKeywords.accountId, accountId));
  }

  async createSocialTrackingKeyword(keyword: InsertSocialTrackingKeyword): Promise<SocialTrackingKeyword> {
    const [newKeyword] = await db.insert(socialTrackingKeywords).values(keyword).returning();
    return newKeyword;
  }

  async deleteSocialTrackingKeyword(id: string): Promise<void> {
    await db.delete(socialTrackingKeywords).where(eq(socialTrackingKeywords.id, id));
  }

  // Social Tracking - Posts
  async getTrackedSocialPosts(clientId: string, limit: number = 100): Promise<TrackedSocialPost[]> {
    return db.select().from(trackedSocialPosts).where(eq(trackedSocialPosts.clientId, clientId)).orderBy(desc(trackedSocialPosts.createdAt)).limit(limit);
  }

  async getTrackedSocialPostsByAccount(accountId: string, limit: number = 100): Promise<TrackedSocialPost[]> {
    return db.select().from(trackedSocialPosts).where(eq(trackedSocialPosts.accountId, accountId)).orderBy(desc(trackedSocialPosts.createdAt)).limit(limit);
  }

  async getTrackedSocialPost(id: string): Promise<TrackedSocialPost | undefined> {
    const [post] = await db.select().from(trackedSocialPosts).where(eq(trackedSocialPosts.id, id));
    return post;
  }

  async createTrackedSocialPost(post: InsertTrackedSocialPost): Promise<TrackedSocialPost> {
    const [newPost] = await db.insert(trackedSocialPosts).values(post).returning();
    return newPost;
  }

  async updateTrackedSocialPost(id: string, post: Partial<InsertTrackedSocialPost>): Promise<TrackedSocialPost | undefined> {
    const [updated] = await db.update(trackedSocialPosts).set(post).where(eq(trackedSocialPosts.id, id)).returning();
    return updated;
  }

  async markSocialPostAsRead(id: string): Promise<void> {
    await db.update(trackedSocialPosts).set({ isRead: true }).where(eq(trackedSocialPosts.id, id));
  }

  async toggleSocialPostFlag(id: string): Promise<TrackedSocialPost | undefined> {
    const [post] = await db.select().from(trackedSocialPosts).where(eq(trackedSocialPosts.id, id));
    if (!post) return undefined;
    const [updated] = await db.update(trackedSocialPosts).set({ isFlagged: !post.isFlagged }).where(eq(trackedSocialPosts.id, id)).returning();
    return updated;
  }

  async socialPostExists(postId: string, accountId: string): Promise<boolean> {
    const [existing] = await db.select().from(trackedSocialPosts).where(and(eq(trackedSocialPosts.postId, postId), eq(trackedSocialPosts.accountId, accountId)));
    return !!existing;
  }

  // Social Engagement History
  async getSocialEngagementHistory(accountId: string, limit: number = 30): Promise<SocialEngagementHistory[]> {
    return db.select().from(socialEngagementHistory).where(eq(socialEngagementHistory.accountId, accountId)).orderBy(desc(socialEngagementHistory.recordedAt)).limit(limit);
  }

  async getSocialPostEngagementHistory(postId: string, limit: number = 30): Promise<SocialEngagementHistory[]> {
    return db.select().from(socialEngagementHistory).where(eq(socialEngagementHistory.postId, postId)).orderBy(desc(socialEngagementHistory.recordedAt)).limit(limit);
  }

  async createSocialEngagementRecord(record: InsertSocialEngagementHistory): Promise<SocialEngagementHistory> {
    const [newRecord] = await db.insert(socialEngagementHistory).values(record).returning();
    return newRecord;
  }

  // Social Keyword Alerts
  async getSocialKeywordAlerts(clientId: string, includeRead: boolean = false): Promise<SocialKeywordAlert[]> {
    if (includeRead) {
      return db.select().from(socialKeywordAlerts).where(and(eq(socialKeywordAlerts.clientId, clientId), eq(socialKeywordAlerts.isDismissed, false))).orderBy(desc(socialKeywordAlerts.createdAt));
    }
    return db.select().from(socialKeywordAlerts).where(and(eq(socialKeywordAlerts.clientId, clientId), eq(socialKeywordAlerts.isRead, false), eq(socialKeywordAlerts.isDismissed, false))).orderBy(desc(socialKeywordAlerts.createdAt));
  }

  async getUnreadAlertCount(clientId: string): Promise<number> {
    const alerts = await db.select().from(socialKeywordAlerts).where(and(eq(socialKeywordAlerts.clientId, clientId), eq(socialKeywordAlerts.isRead, false), eq(socialKeywordAlerts.isDismissed, false)));
    return alerts.length;
  }

  async createSocialKeywordAlert(alert: InsertSocialKeywordAlert): Promise<SocialKeywordAlert> {
    const [newAlert] = await db.insert(socialKeywordAlerts).values(alert).returning();
    return newAlert;
  }

  async markAlertAsRead(id: string): Promise<void> {
    await db.update(socialKeywordAlerts).set({ isRead: true }).where(eq(socialKeywordAlerts.id, id));
  }

  async dismissAlert(id: string): Promise<void> {
    await db.update(socialKeywordAlerts).set({ isDismissed: true }).where(eq(socialKeywordAlerts.id, id));
  }

  async markAllAlertsAsRead(clientId: string): Promise<void> {
    await db.update(socialKeywordAlerts).set({ isRead: true }).where(eq(socialKeywordAlerts.clientId, clientId));
  }

  // Social Auto-Sync Configuration
  async getSocialAutoSyncConfig(clientId: string): Promise<SocialAutoSyncConfig | undefined> {
    const [config] = await db.select().from(socialAutoSyncConfig).where(eq(socialAutoSyncConfig.clientId, clientId));
    return config;
  }

  async createOrUpdateAutoSyncConfig(clientId: string, config: Partial<InsertSocialAutoSyncConfig>): Promise<SocialAutoSyncConfig> {
    const existing = await this.getSocialAutoSyncConfig(clientId);
    if (existing) {
      const [updated] = await db.update(socialAutoSyncConfig).set({ ...config, updatedAt: new Date() }).where(eq(socialAutoSyncConfig.clientId, clientId)).returning();
      return updated;
    }
    const [newConfig] = await db.insert(socialAutoSyncConfig).values({ clientId, ...config }).returning();
    return newConfig;
  }

  async getAutoSyncDueClients(): Promise<SocialAutoSyncConfig[]> {
    return db.select().from(socialAutoSyncConfig).where(
      and(
        eq(socialAutoSyncConfig.isEnabled, true),
        or(
          lte(socialAutoSyncConfig.nextScheduledSync, new Date()),
          isNull(socialAutoSyncConfig.nextScheduledSync)
        )
      )
    );
  }

  // Tracked Influencers (Influencers Club API)
  async getTrackedInfluencers(clientId: string): Promise<TrackedInfluencer[]> {
    return db.select().from(trackedInfluencers).where(eq(trackedInfluencers.clientId, clientId)).orderBy(desc(trackedInfluencers.createdAt));
  }

  async getTrackedInfluencer(id: string): Promise<TrackedInfluencer | undefined> {
    const [influencer] = await db.select().from(trackedInfluencers).where(eq(trackedInfluencers.id, id));
    return influencer;
  }

  async createTrackedInfluencer(influencer: InsertTrackedInfluencer): Promise<TrackedInfluencer> {
    const [newInfluencer] = await db.insert(trackedInfluencers).values(influencer).returning();
    return newInfluencer;
  }

  async updateTrackedInfluencer(id: string, influencer: Partial<InsertTrackedInfluencer>): Promise<TrackedInfluencer | undefined> {
    const [updated] = await db.update(trackedInfluencers).set({ ...influencer, updatedAt: new Date() }).where(eq(trackedInfluencers.id, id)).returning();
    return updated;
  }

  async deleteTrackedInfluencer(id: string): Promise<void> {
    await db.delete(influencerPosts).where(eq(influencerPosts.influencerId, id));
    await db.delete(trackedInfluencers).where(eq(trackedInfluencers.id, id));
  }

  async influencerExists(clientId: string, platform: string, username: string): Promise<boolean> {
    const [existing] = await db.select().from(trackedInfluencers).where(
      and(
        eq(trackedInfluencers.clientId, clientId),
        eq(trackedInfluencers.platform, platform),
        ilike(trackedInfluencers.username, username)
      )
    );
    return !!existing;
  }

  // Influencer Posts
  async getInfluencerPosts(clientId: string, limit: number = 100): Promise<InfluencerPost[]> {
    return db.select().from(influencerPosts).where(eq(influencerPosts.clientId, clientId)).orderBy(desc(influencerPosts.createdAt)).limit(limit);
  }

  async getInfluencerPostsByInfluencer(influencerId: string, limit: number = 50): Promise<InfluencerPost[]> {
    return db.select().from(influencerPosts).where(eq(influencerPosts.influencerId, influencerId)).orderBy(desc(influencerPosts.createdAt)).limit(limit);
  }

  async getInfluencerPost(id: string): Promise<InfluencerPost | undefined> {
    const [post] = await db.select().from(influencerPosts).where(eq(influencerPosts.id, id));
    return post;
  }

  async createInfluencerPost(post: InsertInfluencerPost): Promise<InfluencerPost> {
    const [newPost] = await db.insert(influencerPosts).values(post).returning();
    return newPost;
  }

  async markInfluencerPostAsRead(id: string): Promise<void> {
    await db.update(influencerPosts).set({ isRead: true }).where(eq(influencerPosts.id, id));
  }

  async toggleInfluencerPostFlag(id: string): Promise<InfluencerPost | undefined> {
    const [post] = await db.select().from(influencerPosts).where(eq(influencerPosts.id, id));
    if (!post) return undefined;
    const [updated] = await db.update(influencerPosts).set({ isFlagged: !post.isFlagged }).where(eq(influencerPosts.id, id)).returning();
    return updated;
  }

  async influencerPostExists(postId: string, influencerId: string): Promise<boolean> {
    const [existing] = await db.select().from(influencerPosts).where(
      and(eq(influencerPosts.postId, postId), eq(influencerPosts.influencerId, influencerId))
    );
    return !!existing;
  }

  // Favorite Congress Members
  async getFavoriteCongressMembers(clientId: string): Promise<FavoriteCongressMember[]> {
    return db.select().from(favoriteCongressMembers).where(eq(favoriteCongressMembers.clientId, clientId)).orderBy(desc(favoriteCongressMembers.createdAt));
  }

  async getFavoriteCongressMembersByMatter(matterId: string): Promise<FavoriteCongressMember[]> {
    return db.select().from(favoriteCongressMembers).where(eq(favoriteCongressMembers.matterId, matterId)).orderBy(desc(favoriteCongressMembers.createdAt));
  }

  async getFavoriteCongressMember(id: string): Promise<FavoriteCongressMember | undefined> {
    const [favorite] = await db.select().from(favoriteCongressMembers).where(eq(favoriteCongressMembers.id, id));
    return favorite;
  }

  async createFavoriteCongressMember(favorite: InsertFavoriteCongressMember): Promise<FavoriteCongressMember> {
    const [newFavorite] = await db.insert(favoriteCongressMembers).values(favorite).returning();
    return newFavorite;
  }

  async updateFavoriteCongressMember(id: string, data: Partial<InsertFavoriteCongressMember>): Promise<FavoriteCongressMember | undefined> {
    const [updated] = await db.update(favoriteCongressMembers).set(data).where(eq(favoriteCongressMembers.id, id)).returning();
    return updated;
  }

  async deleteFavoriteCongressMember(id: string): Promise<void> {
    await db.delete(favoriteCongressMembers).where(eq(favoriteCongressMembers.id, id));
  }

  async isFavoriteCongressMember(clientId: string, bioguideId: string): Promise<boolean> {
    const [existing] = await db.select().from(favoriteCongressMembers).where(
      and(eq(favoriteCongressMembers.clientId, clientId), eq(favoriteCongressMembers.bioguideId, bioguideId))
    );
    return !!existing;
  }

  async getFavoriteByBioguideId(clientId: string, bioguideId: string): Promise<FavoriteCongressMember | undefined> {
    const [favorite] = await db.select().from(favoriteCongressMembers).where(
      and(eq(favoriteCongressMembers.clientId, clientId), eq(favoriteCongressMembers.bioguideId, bioguideId))
    );
    return favorite;
  }

  // Staffers
  async getStaffers(clientId: string): Promise<Staffer[]> {
    return db.select().from(staffers).where(eq(staffers.clientId, clientId)).orderBy(desc(staffers.createdAt));
  }

  async searchStaffers(clientId: string, query: {
    q?: string;
    member?: string;
    chamber?: string;
    party?: string;
    state?: string;
    specialty?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ staffers: Staffer[]; total: number }> {
    const conditions = [eq(staffers.clientId, clientId)];
    
    if (query.q) {
      conditions.push(ilike(staffers.name, `%${query.q}%`));
    }
    if (query.member) {
      conditions.push(ilike(staffers.currentMember, `%${query.member}%`));
    }
    if (query.chamber) {
      conditions.push(eq(staffers.chamber, query.chamber));
    }
    if (query.party) {
      conditions.push(eq(staffers.party, query.party));
    }
    if (query.state) {
      conditions.push(eq(staffers.state, query.state));
    }
    if (query.specialty) {
      conditions.push(ilike(staffers.specialty, `%${query.specialty}%`));
    }

    const limit = query.limit || 50;
    const offset = query.offset || 0;

    const results = await db.select().from(staffers)
      .where(and(...conditions))
      .orderBy(desc(staffers.createdAt))
      .limit(limit)
      .offset(offset);

    const [countResult] = await db.select({ count: staffers.id }).from(staffers)
      .where(and(...conditions));

    return {
      staffers: results,
      total: results.length // simplified for now
    };
  }

  async getStaffer(id: string): Promise<Staffer | undefined> {
    const [staffer] = await db.select().from(staffers).where(eq(staffers.id, id));
    return staffer;
  }

  async getStaffersByMember(clientId: string, memberName: string): Promise<Staffer[]> {
    return db.select().from(staffers).where(
      and(eq(staffers.clientId, clientId), ilike(staffers.currentMember, `%${memberName}%`))
    );
  }

  async getStaffersByOrganization(clientId: string, orgName: string): Promise<Staffer[]> {
    return db.select().from(staffers).where(
      and(eq(staffers.clientId, clientId), ilike(staffers.currentOrganization, `%${orgName}%`))
    );
  }

  async createStaffer(staffer: InsertStaffer): Promise<Staffer> {
    const [newStaffer] = await db.insert(staffers).values(staffer).returning();
    return newStaffer;
  }

  async updateStaffer(id: string, staffer: Partial<InsertStaffer>): Promise<Staffer | undefined> {
    const [updated] = await db.update(staffers)
      .set({ ...staffer, lastUpdated: new Date() })
      .where(eq(staffers.id, id))
      .returning();
    return updated;
  }

  async deleteStaffer(id: string): Promise<void> {
    await db.delete(stafferCareerPositions).where(eq(stafferCareerPositions.stafferId, id));
    await db.delete(stafferConnections).where(eq(stafferConnections.stafferId, id));
    await db.delete(staffers).where(eq(staffers.id, id));
  }

  // Staffer Career Positions
  async getStafferCareerPositions(stafferId: string): Promise<StafferCareerPosition[]> {
    return db.select().from(stafferCareerPositions)
      .where(eq(stafferCareerPositions.stafferId, stafferId))
      .orderBy(desc(stafferCareerPositions.startYear));
  }

  async createStafferCareerPosition(position: InsertStafferCareerPosition): Promise<StafferCareerPosition> {
    const [newPosition] = await db.insert(stafferCareerPositions).values(position).returning();
    return newPosition;
  }

  async updateStafferCareerPosition(id: string, position: Partial<InsertStafferCareerPosition>): Promise<StafferCareerPosition | undefined> {
    const [updated] = await db.update(stafferCareerPositions)
      .set(position)
      .where(eq(stafferCareerPositions.id, id))
      .returning();
    return updated;
  }

  async deleteStafferCareerPosition(id: string): Promise<void> {
    await db.delete(stafferCareerPositions).where(eq(stafferCareerPositions.id, id));
  }

  // Staffer Connections
  async getStafferConnections(stafferId: string): Promise<StafferConnection[]> {
    return db.select().from(stafferConnections)
      .where(eq(stafferConnections.stafferId, stafferId))
      .orderBy(desc(stafferConnections.strength));
  }

  async createStafferConnection(connection: InsertStafferConnection): Promise<StafferConnection> {
    const [newConnection] = await db.insert(stafferConnections).values(connection).returning();
    return newConnection;
  }

  async updateStafferConnection(id: string, connection: Partial<InsertStafferConnection>): Promise<StafferConnection | undefined> {
    const [updated] = await db.update(stafferConnections)
      .set(connection)
      .where(eq(stafferConnections.id, id))
      .returning();
    return updated;
  }

  async deleteStafferConnection(id: string): Promise<void> {
    await db.delete(stafferConnections).where(eq(stafferConnections.id, id));
  }

  // Political Organizations
  async getPoliticalOrganizations(clientId?: string): Promise<PoliticalOrganization[]> {
    if (clientId) {
      return db.select().from(politicalOrganizations)
        .where(eq(politicalOrganizations.clientId, clientId))
        .orderBy(politicalOrganizations.name);
    }
    return db.select().from(politicalOrganizations).orderBy(politicalOrganizations.name);
  }

  async getPoliticalOrganization(id: string, clientId: string): Promise<PoliticalOrganization | undefined> {
    const [org] = await db.select().from(politicalOrganizations)
      .where(and(eq(politicalOrganizations.id, id), eq(politicalOrganizations.clientId, clientId)));
    return org;
  }

  async getPoliticalOrganizationByName(name: string, clientId: string): Promise<PoliticalOrganization | undefined> {
    const [org] = await db.select().from(politicalOrganizations)
      .where(and(ilike(politicalOrganizations.name, name), eq(politicalOrganizations.clientId, clientId)));
    return org;
  }

  async createPoliticalOrganization(org: InsertPoliticalOrganization): Promise<PoliticalOrganization> {
    const [newOrg] = await db.insert(politicalOrganizations).values(org).returning();
    return newOrg;
  }

  async updatePoliticalOrganization(id: string, clientId: string, org: Partial<InsertPoliticalOrganization>): Promise<PoliticalOrganization | undefined> {
    const [updated] = await db.update(politicalOrganizations)
      .set(org)
      .where(and(eq(politicalOrganizations.id, id), eq(politicalOrganizations.clientId, clientId)))
      .returning();
    return updated;
  }

  async deletePoliticalOrganization(id: string, clientId: string): Promise<void> {
    await db.delete(politicalOrganizations)
      .where(and(eq(politicalOrganizations.id, id), eq(politicalOrganizations.clientId, clientId)));
  }

  // Platform Modules
  async getModules(): Promise<PlatformModule[]> {
    return db.select().from(platformModules).orderBy(platformModules.name);
  }

  async getModuleByKey(key: string): Promise<PlatformModule | undefined> {
    const [mod] = await db.select().from(platformModules).where(eq(platformModules.key, key));
    return mod;
  }

  async createModule(mod: InsertPlatformModule): Promise<PlatformModule> {
    const [created] = await db.insert(platformModules).values(mod).returning();
    return created;
  }

  // Client Modules
  async getClientModules(clientId: string): Promise<(ClientModule & { module: PlatformModule })[]> {
    const cms = await db.select().from(clientModules).where(eq(clientModules.clientId, clientId));
    const results = [];
    for (const cm of cms) {
      const [mod] = await db.select().from(platformModules).where(eq(platformModules.id, cm.moduleId));
      if (mod) results.push({ ...cm, module: mod });
    }
    return results;
  }

  async enableClientModule(clientId: string, moduleId: string): Promise<ClientModule> {
    const existing = await db.select().from(clientModules)
      .where(and(eq(clientModules.clientId, clientId), eq(clientModules.moduleId, moduleId)));
    if (existing.length > 0) {
      const [updated] = await db.update(clientModules).set({ enabled: true }).where(eq(clientModules.id, existing[0].id)).returning();
      return updated;
    }
    const [created] = await db.insert(clientModules).values({ clientId, moduleId, enabled: true }).returning();
    return created;
  }

  async disableClientModule(clientId: string, moduleId: string): Promise<void> {
    await db.update(clientModules).set({ enabled: false })
      .where(and(eq(clientModules.clientId, clientId), eq(clientModules.moduleId, moduleId)));
  }

  async isModuleEnabled(clientId: string, moduleKey: string): Promise<boolean> {
    const [mod] = await db.select().from(platformModules).where(eq(platformModules.key, moduleKey));
    if (!mod) return false;
    const [cm] = await db.select().from(clientModules)
      .where(and(eq(clientModules.clientId, clientId), eq(clientModules.moduleId, mod.id), eq(clientModules.enabled, true)));
    return !!cm;
  }

  // Sports Teams
  async getSportsTeams(clientId: string): Promise<SportsTeam[]> {
    return db.select().from(sportsTeams)
      .where(eq(sportsTeams.clientId, clientId))
      .orderBy(sportsTeams.name);
  }

  async getSportsTeam(id: string): Promise<SportsTeam | undefined> {
    const [team] = await db.select().from(sportsTeams).where(eq(sportsTeams.id, id));
    return team;
  }

  async createSportsTeam(team: InsertSportsTeam): Promise<SportsTeam> {
    const [created] = await db.insert(sportsTeams).values(team).returning();
    return created;
  }

  async updateSportsTeam(id: string, team: Partial<InsertSportsTeam>): Promise<SportsTeam | undefined> {
    const [updated] = await db.update(sportsTeams)
      .set({ ...team, updatedAt: new Date() })
      .where(eq(sportsTeams.id, id))
      .returning();
    return updated;
  }

  async deleteSportsTeam(id: string): Promise<void> {
    await db.delete(sportsTeams).where(eq(sportsTeams.id, id));
  }

  // Sports Contacts
  async getSportsContact(id: string): Promise<SportsContact | undefined> {
    const [contact] = await db.select().from(sportsContacts).where(eq(sportsContacts.id, id));
    return contact;
  }

  async getSportsContacts(teamId: string): Promise<SportsContact[]> {
    return db.select().from(sportsContacts)
      .where(eq(sportsContacts.teamId, teamId))
      .orderBy(sportsContacts.name);
  }

  async getSportsContactsByClient(clientId: string): Promise<SportsContact[]> {
    return db.select().from(sportsContacts)
      .where(eq(sportsContacts.clientId, clientId))
      .orderBy(sportsContacts.name);
  }

  async createSportsContact(contact: InsertSportsContact): Promise<SportsContact> {
    const [created] = await db.insert(sportsContacts).values(contact).returning();
    return created;
  }

  async updateSportsContact(id: string, contact: Partial<InsertSportsContact>): Promise<SportsContact | undefined> {
    const [updated] = await db.update(sportsContacts)
      .set(contact)
      .where(eq(sportsContacts.id, id))
      .returning();
    return updated;
  }

  async deleteSportsContact(id: string): Promise<void> {
    await db.delete(sportsContacts).where(eq(sportsContacts.id, id));
  }

  // Customers
  async getCustomers(clientId: string): Promise<Customer[]> {
    return db.select().from(customers).where(eq(customers.clientId, clientId)).orderBy(desc(customers.createdAt));
  }

  async getCustomer(id: string): Promise<Customer | undefined> {
    const [customer] = await db.select().from(customers).where(eq(customers.id, id));
    return customer;
  }

  async getCustomersByMatter(matterId: string): Promise<Customer[]> {
    return db.select().from(customers).where(eq(customers.matterId, matterId)).orderBy(customers.name);
  }

  async searchCustomers(clientId: string, query: string): Promise<Customer[]> {
    return db.select().from(customers).where(
      and(
        eq(customers.clientId, clientId),
        or(
          ilike(customers.name, `%${query}%`),
          ilike(customers.organization, `%${query}%`),
          ilike(customers.title, `%${query}%`)
        )
      )
    ).orderBy(customers.name).limit(50);
  }

  async createCustomer(customer: InsertCustomer): Promise<Customer> {
    const [newCustomer] = await db.insert(customers).values(customer).returning();
    return newCustomer;
  }

  async updateCustomer(id: string, data: Partial<InsertCustomer>): Promise<Customer | undefined> {
    const [updated] = await db.update(customers)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(customers.id, id))
      .returning();
    return updated;
  }

  async deleteCustomer(id: string): Promise<void> {
    await db.delete(customers).where(eq(customers.id, id));
  }

  async getCustomerBySourceId(clientId: string, sourceType: string, sourceId: string): Promise<Customer | undefined> {
    const [customer] = await db.select().from(customers).where(
      and(
        eq(customers.clientId, clientId),
        eq(customers.sourceType, sourceType),
        eq(customers.sourceId, sourceId)
      )
    );
    return customer;
  }

  // Customer Portal Assignments
  async getCustomerPortalAssignments(customerId: string): Promise<CustomerPortalAssignment[]> {
    return db.select().from(customerPortalAssignments).where(eq(customerPortalAssignments.customerId, customerId));
  }

  async getPortalCustomerAssignments(portalId: string): Promise<CustomerPortalAssignment[]> {
    return db.select().from(customerPortalAssignments).where(eq(customerPortalAssignments.portalId, portalId));
  }

  async createCustomerPortalAssignment(data: InsertCustomerPortalAssignment): Promise<CustomerPortalAssignment> {
    const [assignment] = await db.insert(customerPortalAssignments).values(data).returning();
    return assignment;
  }

  async deleteCustomerPortalAssignment(id: string): Promise<void> {
    await db.delete(customerPortalAssignments).where(eq(customerPortalAssignments.id, id));
  }

  async deleteCustomerPortalAssignmentByIds(customerId: string, portalId: string): Promise<void> {
    await db.delete(customerPortalAssignments).where(
      and(
        eq(customerPortalAssignments.customerId, customerId),
        eq(customerPortalAssignments.portalId, portalId)
      )
    );
  }

  // ==================== RSS FEEDS ====================

  async getRssFeeds(): Promise<RssFeed[]> {
    return db.select().from(rssFeeds).orderBy(rssFeeds.tier, rssFeeds.name);
  }

  async getActiveRssFeeds(): Promise<RssFeed[]> {
    return db.select().from(rssFeeds)
      .where(eq(rssFeeds.isActive, true))
      .orderBy(rssFeeds.tier, rssFeeds.name);
  }

  async getRssFeed(id: string): Promise<RssFeed | undefined> {
    const [feed] = await db.select().from(rssFeeds).where(eq(rssFeeds.id, id));
    return feed;
  }

  async createRssFeed(feed: InsertRssFeed): Promise<RssFeed> {
    const [newFeed] = await db.insert(rssFeeds).values(feed).returning();
    return newFeed;
  }

  async updateRssFeed(id: string, data: Partial<InsertRssFeed>): Promise<RssFeed | undefined> {
    const [updated] = await db.update(rssFeeds)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(rssFeeds.id, id))
      .returning();
    return updated;
  }

  async deleteRssFeed(id: string): Promise<void> {
    await db.delete(rssFeeds).where(eq(rssFeeds.id, id));
  }

  // ==================== NEWS PREFERENCES ====================

  async getNewsPreferences(clientId: string): Promise<NewsPreferences | undefined> {
    const [prefs] = await db.select().from(newsPreferences)
      .where(eq(newsPreferences.clientId, clientId));
    return prefs;
  }

  async createNewsPreferences(prefs: InsertNewsPreferences): Promise<NewsPreferences> {
    const [newPrefs] = await db.insert(newsPreferences).values(prefs).returning();
    return newPrefs;
  }

  async updateNewsPreferences(id: string, data: Partial<InsertNewsPreferences>): Promise<NewsPreferences | undefined> {
    const [updated] = await db.update(newsPreferences)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(newsPreferences.id, id))
      .returning();
    return updated;
  }

  // ==================== RSS FEED CLIENT ASSIGNMENTS ====================

  async getRssFeedClientAssignments(feedId: string): Promise<RssFeedClientAssignment[]> {
    return db.select().from(rssFeedClientAssignments)
      .where(eq(rssFeedClientAssignments.feedId, feedId))
      .orderBy(desc(rssFeedClientAssignments.assignedAt));
  }

  async getClientRssFeeds(clientId: string): Promise<RssFeed[]> {
    const assignments = await db.select({ feedId: rssFeedClientAssignments.feedId })
      .from(rssFeedClientAssignments)
      .where(eq(rssFeedClientAssignments.clientId, clientId));
    
    if (assignments.length === 0) return [];
    
    const feedIds = assignments.map(a => a.feedId);
    return db.select().from(rssFeeds)
      .where(or(...feedIds.map(id => eq(rssFeeds.id, id))));
  }

  async assignRssFeedToClient(feedId: string, clientId: string, assignedBy: string): Promise<RssFeedClientAssignment> {
    const [assignment] = await db.insert(rssFeedClientAssignments)
      .values({ feedId, clientId, assignedBy })
      .returning();
    return assignment;
  }

  async unassignRssFeedFromClient(feedId: string, clientId: string): Promise<void> {
    await db.delete(rssFeedClientAssignments)
      .where(and(
        eq(rssFeedClientAssignments.feedId, feedId),
        eq(rssFeedClientAssignments.clientId, clientId)
      ));
  }

  async getAllRssFeedAssignments(): Promise<(RssFeedClientAssignment & { feedName?: string; clientName?: string })[]> {
    const assignments = await db.select().from(rssFeedClientAssignments);
    return assignments;
  }

  // High Intent Keywords
  async getHighIntentKeywords(clientId: string): Promise<HighIntentKeyword[]> {
    return db.select().from(highIntentKeywords)
      .where(eq(highIntentKeywords.clientId, clientId))
      .orderBy(desc(highIntentKeywords.createdAt));
  }

  async createHighIntentKeyword(keyword: InsertHighIntentKeyword): Promise<HighIntentKeyword> {
    const [created] = await db.insert(highIntentKeywords).values(keyword).returning();
    return created;
  }

  async updateHighIntentKeyword(id: string, data: Partial<InsertHighIntentKeyword>): Promise<HighIntentKeyword | undefined> {
    const [updated] = await db.update(highIntentKeywords).set(data).where(eq(highIntentKeywords.id, id)).returning();
    return updated;
  }

  async deleteHighIntentKeyword(id: string): Promise<void> {
    await db.delete(highIntentKeywords).where(eq(highIntentKeywords.id, id));
  }

  async incrementKeywordMatchCount(id: string): Promise<void> {
    const [keyword] = await db.select().from(highIntentKeywords).where(eq(highIntentKeywords.id, id));
    if (keyword) {
      await db.update(highIntentKeywords)
        .set({ matchCount: (keyword.matchCount || 0) + 1 })
        .where(eq(highIntentKeywords.id, id));
    }
  }

  // News Article Portal Assignments
  async getArticlePortalAssignments(articleId: string): Promise<NewsArticlePortalAssignment[]> {
    return db.select().from(newsArticlePortalAssignments)
      .where(eq(newsArticlePortalAssignments.articleId, articleId));
  }

  async assignArticleToPortal(articleId: string, portalId: string, clientId: string, assignedBy?: string): Promise<NewsArticlePortalAssignment> {
    const [assignment] = await db.insert(newsArticlePortalAssignments)
      .values({ articleId, portalId, clientId, assignedBy })
      .returning();
    return assignment;
  }

  async unassignArticleFromPortal(articleId: string, portalId: string): Promise<void> {
    await db.delete(newsArticlePortalAssignments)
      .where(and(
        eq(newsArticlePortalAssignments.articleId, articleId),
        eq(newsArticlePortalAssignments.portalId, portalId)
      ));
  }

  async getClientArticleAssignments(clientId: string): Promise<NewsArticlePortalAssignment[]> {
    return db.select().from(newsArticlePortalAssignments)
      .where(eq(newsArticlePortalAssignments.clientId, clientId))
      .orderBy(desc(newsArticlePortalAssignments.assignedAt));
  }

  async getPortalArticles(portalId: string): Promise<NewsArticle[]> {
    const assignments = await db.select()
      .from(newsArticlePortalAssignments)
      .where(eq(newsArticlePortalAssignments.portalId, portalId));
    
    if (assignments.length === 0) return [];
    
    const articleIds = assignments.map(a => a.articleId);
    const articles = await db.select()
      .from(newsArticles)
      .where(or(...articleIds.map(id => eq(newsArticles.id, id))))
      .orderBy(desc(newsArticles.publishedAt));
    
    return articles;
  }

  // Committee Meeting Portal Assignments
  async getMeetingPortalAssignments(eventId: number, chamber: string): Promise<CommitteeMeetingPortalAssignment[]> {
    return db.select().from(committeeMeetingPortalAssignments)
      .where(and(
        eq(committeeMeetingPortalAssignments.eventId, eventId),
        eq(committeeMeetingPortalAssignments.chamber, chamber)
      ));
  }

  async getClientMeetingAssignments(clientId: string): Promise<CommitteeMeetingPortalAssignment[]> {
    return db.select().from(committeeMeetingPortalAssignments)
      .where(eq(committeeMeetingPortalAssignments.clientId, clientId))
      .orderBy(desc(committeeMeetingPortalAssignments.meetingDate));
  }

  async assignMeetingToPortal(data: InsertCommitteeMeetingPortalAssignment): Promise<CommitteeMeetingPortalAssignment> {
    const [assignment] = await db.insert(committeeMeetingPortalAssignments)
      .values(data)
      .returning();
    return assignment;
  }

  async unassignMeetingFromPortal(eventId: number, chamber: string, portalId: string): Promise<void> {
    await db.delete(committeeMeetingPortalAssignments)
      .where(and(
        eq(committeeMeetingPortalAssignments.eventId, eventId),
        eq(committeeMeetingPortalAssignments.chamber, chamber),
        eq(committeeMeetingPortalAssignments.portalId, portalId)
      ));
  }

  async getPortalMeetings(portalId: string): Promise<CommitteeMeetingPortalAssignment[]> {
    return db.select().from(committeeMeetingPortalAssignments)
      .where(eq(committeeMeetingPortalAssignments.portalId, portalId))
      .orderBy(desc(committeeMeetingPortalAssignments.meetingDate));
  }

  // Rank Tracking
  async getRankTrackedQueries(clientId: string): Promise<RankTrackedQuery[]> {
    return db.select().from(rankTrackedQueries)
      .where(eq(rankTrackedQueries.clientId, clientId))
      .orderBy(desc(rankTrackedQueries.createdAt));
  }

  async getRankTrackedQuery(id: string): Promise<RankTrackedQuery | undefined> {
    const [query] = await db.select().from(rankTrackedQueries).where(eq(rankTrackedQueries.id, id));
    return query;
  }

  async createRankTrackedQuery(data: InsertRankTrackedQuery): Promise<RankTrackedQuery> {
    const [query] = await db.insert(rankTrackedQueries).values(data).returning();
    return query;
  }

  async updateRankTrackedQuery(id: string, data: Partial<InsertRankTrackedQuery>): Promise<RankTrackedQuery | undefined> {
    const [query] = await db.update(rankTrackedQueries).set(data).where(eq(rankTrackedQueries.id, id)).returning();
    return query;
  }

  async deleteRankTrackedQuery(id: string): Promise<void> {
    await db.delete(rankTrackingResults).where(eq(rankTrackingResults.queryId, id));
    await db.delete(rankTrackedQueries).where(eq(rankTrackedQueries.id, id));
  }

  async updateRankTrackedQueryLastChecked(id: string): Promise<void> {
    await db.update(rankTrackedQueries).set({ lastCheckedAt: new Date() }).where(eq(rankTrackedQueries.id, id));
  }

  async getRankTrackingResults(queryId: string): Promise<RankTrackingResult[]> {
    return db.select().from(rankTrackingResults)
      .where(eq(rankTrackingResults.queryId, queryId))
      .orderBy(desc(rankTrackingResults.checkedAt));
  }

  async createRankTrackingResults(results: InsertRankTrackingResult[]): Promise<RankTrackingResult[]> {
    if (results.length === 0) return [];
    return db.insert(rankTrackingResults).values(results).returning();
  }

  // Staffer-Bill Associations
  async getStafferBillAssociations(clientId: string, filters?: { stafferId?: string; stafferType?: string; trackedBillId?: string }): Promise<StafferBillAssociation[]> {
    const conditions = [and(eq(stafferBillAssociations.clientId, clientId), sql`${stafferBillAssociations.stafferType} is distinct from 'legistorm'`)];
    if (filters?.stafferId) conditions.push(eq(stafferBillAssociations.stafferId, filters.stafferId));
    if (filters?.stafferType) conditions.push(eq(stafferBillAssociations.stafferType, filters.stafferType));
    if (filters?.trackedBillId) conditions.push(eq(stafferBillAssociations.trackedBillId, filters.trackedBillId));
    return db.select().from(stafferBillAssociations).where(and(...conditions)).orderBy(desc(stafferBillAssociations.createdAt));
  }

  async getStafferBillAssociation(id: string): Promise<StafferBillAssociation | undefined> {
    const [result] = await db.select().from(stafferBillAssociations).where(and(eq(stafferBillAssociations.id, id), sql`${stafferBillAssociations.stafferType} is distinct from 'legistorm'`));
    return result;
  }

  async createStafferBillAssociation(data: InsertStafferBillAssociation): Promise<StafferBillAssociation> {
    const [result] = await db.insert(stafferBillAssociations).values(data).returning();
    return result;
  }

  async updateStafferBillAssociation(id: string, data: Partial<InsertStafferBillAssociation>): Promise<StafferBillAssociation | undefined> {
    const [result] = await db.update(stafferBillAssociations).set({ ...data, updatedAt: new Date() }).where(eq(stafferBillAssociations.id, id)).returning();
    return result;
  }

  async deleteStafferBillAssociation(id: string): Promise<void> {
    await db.delete(stafferBillAssociations).where(eq(stafferBillAssociations.id, id));
  }

  async getStafferBillsByStaffer(clientId: string, stafferType: string, stafferId: string): Promise<StafferBillAssociation[]> {
    return db.select().from(stafferBillAssociations)
      .where(and(and(eq(stafferBillAssociations.clientId, clientId), sql`${stafferBillAssociations.stafferType} is distinct from 'legistorm'`), eq(stafferBillAssociations.stafferType, stafferType), eq(stafferBillAssociations.stafferId, stafferId)))
      .orderBy(desc(stafferBillAssociations.yearStart));
  }

  async getStafferBillsByBill(clientId: string, trackedBillId: string): Promise<StafferBillAssociation[]> {
    return db.select().from(stafferBillAssociations)
      .where(and(and(eq(stafferBillAssociations.clientId, clientId), sql`${stafferBillAssociations.stafferType} is distinct from 'legistorm'`), eq(stafferBillAssociations.trackedBillId, trackedBillId)))
      .orderBy(stafferBillAssociations.stafferName);
  }

  async getMarketingData(clientId: string, category?: string): Promise<MarketingIntelligenceData[]> {
    if (category) {
      return db.select().from(marketingIntelligenceData)
        .where(and(eq(marketingIntelligenceData.clientId, clientId), eq(marketingIntelligenceData.category, category)))
        .orderBy(marketingIntelligenceData.sortOrder);
    }
    return db.select().from(marketingIntelligenceData)
      .where(eq(marketingIntelligenceData.clientId, clientId))
      .orderBy(marketingIntelligenceData.sortOrder);
  }

  async createMarketingData(data: InsertMarketingIntelligenceData): Promise<MarketingIntelligenceData> {
    const [result] = await db.insert(marketingIntelligenceData).values(data).returning();
    return result;
  }

  async updateMarketingData(id: string, data: Partial<InsertMarketingIntelligenceData>): Promise<MarketingIntelligenceData | undefined> {
    const [result] = await db.update(marketingIntelligenceData)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(marketingIntelligenceData.id, id))
      .returning();
    return result;
  }

  async deleteMarketingData(id: string): Promise<void> {
    await db.delete(marketingIntelligenceData).where(eq(marketingIntelligenceData.id, id));
  }

  async getMarketingRecommendations(clientId: string): Promise<MarketingAiRecommendation[]> {
    return db.select().from(marketingAiRecommendations)
      .where(eq(marketingAiRecommendations.clientId, clientId))
      .orderBy(desc(marketingAiRecommendations.createdAt));
  }

  async createMarketingRecommendation(data: InsertMarketingAiRecommendation): Promise<MarketingAiRecommendation> {
    const [result] = await db.insert(marketingAiRecommendations).values(data).returning();
    return result;
  }

  async updateMarketingRecommendation(id: string, data: Partial<InsertMarketingAiRecommendation>): Promise<MarketingAiRecommendation | undefined> {
    const [result] = await db.update(marketingAiRecommendations)
      .set(data)
      .where(eq(marketingAiRecommendations.id, id))
      .returning();
    return result;
  }

  async deleteMarketingRecommendation(id: string): Promise<void> {
    await db.delete(marketingAiRecommendations).where(eq(marketingAiRecommendations.id, id));
  }
}

export const storage = new DatabaseStorage();
