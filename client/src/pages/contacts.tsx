import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { formatUsPhone } from "@/lib/phone";
import { useToast } from "@/hooks/use-toast";
import { useLocation, useSearch } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Users, Plus, Search, MoreHorizontal, Edit, Trash2, Star, Mail, Phone, Building2, FolderOpen, X } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Contact, InsertContact, ContactList } from "@shared/schema";
import { OrgProfileSheet } from "@/components/org-profile-sheet";
import { EmptyState } from "@/components/empty-state";
import { PageHeader, PageShell, SectionHeader, type HeaderStat } from "@/components/page-header";


type SortKey = "priority" | "name" | "recent";

const CHAMBERS = ["House", "Senate", "Administration", "Agency", "Lobbyist", "Other"];

const BAND_FILTER =
  "rounded-md px-3 py-1 text-sm font-medium text-white/75 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 aria-pressed:bg-white aria-pressed:text-[#14253D] aria-pressed:shadow-sm";

// Contacts arrive as "D"/"R"/"I" from the form and as "Democrat"/"Republican"
// from the Staff Directory's "Add to Client Contacts", so read both.
function partyOf(party: string | null | undefined): { label: string; cls: string } | null {
  const raw = (party || "").trim();
  const p = raw.toLowerCase();
  if (!p || p === "n/a") return null;
  if (["d", "dem", "democrat", "democratic"].includes(p))
    return { label: "Democrat", cls: "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-300" };
  if (["r", "rep", "republican"].includes(p))
    return { label: "Republican", cls: "border-red-200 bg-red-50 text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300" };
  if (["i", "ind", "independent"].includes(p)) return { label: "Independent", cls: "bg-muted text-foreground/80" };
  // Anything else is shown exactly as stored.
  return { label: raw, cls: "" };
}

function initialsOf(c: Pick<Contact, "firstName" | "lastName">) {
  return `${c.firstName?.[0] ?? ""}${c.lastName?.[0] ?? ""}`.toUpperCase() || "?";
}

const fullName = (c: Pick<Contact, "firstName" | "lastName">) => `${c.firstName} ${c.lastName}`.trim();

function ContactCard({
  contact,
  lists,
  onEdit,
  onOrg,
  onDelete,
  onMove,
}: {
  contact: Contact;
  lists: ContactList[];
  onEdit: () => void;
  onOrg: () => void;
  onDelete: () => void;
  onMove: (listId: string | null) => void;
}) {
  const party = partyOf(contact.party);
  const list = contact.listId ? lists.find((l) => l.id === contact.listId) : undefined;
  const priority = typeof contact.priority === "number" ? contact.priority : 0;
  const high = priority >= 4;
  return (
    <div
      className={`flex h-full flex-col rounded-xl border bg-card p-4 shadow-sm transition hover:border-primary/40 hover:shadow-md ${
        high ? "border-t-[3px] border-t-primary" : ""
      }`}
      data-testid={`contact-card-${contact.id}`}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#14253D] text-sm font-bold text-white shadow-sm dark:bg-white/10"
        >
          {initialsOf(contact)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <h3 className="truncate text-[15px] font-semibold leading-tight text-foreground">{fullName(contact)}</h3>
            {high && <Star className="h-3.5 w-3.5 shrink-0 fill-primary text-primary" aria-label="High priority" />}
          </div>
          <p className="mt-0.5 line-clamp-2 text-sm text-foreground/80">{contact.title || "No title yet"}</p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="-mr-1 -mt-1 h-8 w-8 shrink-0 text-muted-foreground"
              aria-label={`Actions for ${fullName(contact)}`}
              data-testid={`button-contact-menu-${contact.id}`}
            >
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={onEdit}>
              <Edit className="mr-2 h-4 w-4" />
              Edit
            </DropdownMenuItem>
            {contact.organization && (
              <DropdownMenuItem onClick={onOrg} data-testid={`menu-org-profile-${contact.id}`}>
                <Building2 className="mr-2 h-4 w-4" />
                Organization profile
              </DropdownMenuItem>
            )}
            {lists.length > 0 && (
              <>
                <DropdownMenuSeparator />
                {lists.map((l) => (
                  <DropdownMenuItem
                    key={l.id}
                    disabled={contact.listId === l.id}
                    onClick={() => onMove(l.id)}
                    data-testid={`menu-add-to-list-${l.id}`}
                  >
                    <FolderOpen className="mr-2 h-4 w-4" />
                    {contact.listId === l.id ? `In "${l.name}"` : `Add to "${l.name}"`}
                  </DropdownMenuItem>
                ))}
                {contact.listId && (
                  <DropdownMenuItem onClick={() => onMove(null)} data-testid={`menu-remove-from-list-${contact.id}`}>
                    <X className="mr-2 h-4 w-4" />
                    Remove from list
                  </DropdownMenuItem>
                )}
              </>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive" onClick={onDelete} data-testid={`menu-delete-contact-${contact.id}`}>
              <Trash2 className="mr-2 h-4 w-4" />
              Delete…
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {contact.organization && (
        <button
          type="button"
          onClick={onOrg}
          className="group mt-3 flex w-full min-w-0 items-center gap-1.5 text-left text-sm text-muted-foreground hover:text-primary"
          title="View organization profile"
          data-testid={`button-org-profile-${contact.id}`}
        >
          <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="truncate underline-offset-2 group-hover:underline">{contact.organization}</span>
          <span className="ml-auto shrink-0 text-xs font-semibold text-primary opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
            Profile
          </span>
        </button>
      )}

      {(contact.chamber || party || contact.state || list || priority > 0) && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {contact.chamber && <Badge variant="secondary">{contact.chamber}</Badge>}
          {party && (
            <Badge variant="outline" className={party.cls}>
              {party.label}
            </Badge>
          )}
          {contact.state && <Badge variant="outline">{contact.state}</Badge>}
          {list && (
            <Badge variant="outline" className="border-primary/30 text-primary">
              <FolderOpen className="mr-1 h-3 w-3" aria-hidden />
              {list.name}
            </Badge>
          )}
          {priority > 0 && !high && (
            <Badge variant="outline" className="tabular-nums text-muted-foreground">
              Priority {priority}
            </Badge>
          )}
        </div>
      )}

      {contact.notes && (
        <p className="mt-3 line-clamp-2 border-l-2 border-primary/30 pl-2.5 text-sm text-muted-foreground" title={contact.notes}>
          {contact.notes}
        </p>
      )}

      {(contact.email || contact.phone) && (
        <div className="mt-auto pt-3">
          <div className="flex flex-col gap-1.5 border-t pt-3 text-xs text-muted-foreground">
            {contact.email && (
              <a href={`mailto:${contact.email}`} className="flex min-w-0 items-center gap-1.5 hover:text-primary">
                <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="truncate">{contact.email}</span>
              </a>
            )}
            {contact.phone && (
              <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`} className="flex min-w-0 items-center gap-1.5 tabular-nums hover:text-primary">
                <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden />
                {contact.phone}
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ContactGridSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading contacts">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="rounded-xl border bg-card p-4 shadow-sm">
          <div className="flex items-start gap-3">
            <Skeleton className="h-10 w-10 shrink-0 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3.5 w-1/2" />
            </div>
          </div>
          <Skeleton className="mt-4 h-3.5 w-3/4" />
          <div className="mt-3 flex gap-1.5">
            <Skeleton className="h-5 w-14" />
            <Skeleton className="h-5 w-16" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function Contacts() {
  const { toast } = useToast();
  const [location, setLocation] = useLocation();
  const [searchQuery, setSearchQuery] = useState("");
  const [filterChamber, setFilterChamber] = useState<string>("all");
  const [filterList, setFilterList] = useState<string>("all");
  const [creatingList, setCreatingList] = useState(false);
  const [newListName, setNewListName] = useState("");
  const [showNewListDialog, setShowNewListDialog] = useState(false);
  const [orgName, setOrgName] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortKey>("priority");
  const [pendingDelete, setPendingDelete] = useState<Contact | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [formData, setFormData] = useState<Partial<InsertContact>>({
    firstName: "",
    lastName: "",
    title: "",
    organization: "",
    email: "",
    phone: "",
    party: "",
    state: "",
    chamber: "",
    notes: "",
    priority: 0,
  });

  // Global search links here as /contacts?q=<name>: pre-fill the filter.
  const urlSearch = useSearch();
  useEffect(() => {
    const q = new URLSearchParams(urlSearch).get("q");
    if (q) {
      setSearchQuery(q);
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [urlSearch]);

  // Handle query parameters for adding a new contact from staffer lookup
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('add') === 'true') {
      const firstName = urlParams.get('firstName') || '';
      const lastName = urlParams.get('lastName') || '';
      const email = urlParams.get('email') || '';
      const title = urlParams.get('title') || '';
      const organization = urlParams.get('organization') || '';
      
      setFormData({
        firstName,
        lastName,
        email,
        title,
        organization,
        phone: "",
        party: "",
        state: "",
        chamber: "",
        notes: "",
        priority: 0,
      });
      setEditingContact(null);
      setIsDialogOpen(true);
      // Clear the URL params without reloading
      window.history.replaceState({}, '', '/contacts');
    }
  }, []);

  const { data: contacts, error: contactsError, refetch: refetchContacts } = useQuery<Contact[]>({
    queryKey: ["/api/contacts"],
  });

  const { data: contactLists, error: listsError, refetch: refetchLists } = useQuery<ContactList[]>({
    queryKey: ["/api/contact-lists"],
  });

  const createListMutation = useMutation({
    mutationFn: async (name: string) => {
      const res = await apiRequest("POST", "/api/contact-lists", { name });
      return res.json();
    },
    onSuccess: (list: ContactList) => {
      queryClient.invalidateQueries({ queryKey: ["/api/contact-lists"] });
      if (isDialogOpen) setFormData((prev) => ({ ...prev, listId: list.id }));
      setCreatingList(false);
      setShowNewListDialog(false);
      setNewListName("");
      toast({ title: `List "${list.name}" created` });
    },
    onError: (error: Error) => {
      toast({ title: "Error creating list", description: error.message, variant: "destructive" });
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: InsertContact) => {
      return apiRequest("POST", "/api/contacts", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/contacts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      toast({ title: "Contact created successfully" });
      resetForm();
    },
    onError: (error: Error) => {
      toast({ title: "Error creating contact", description: error.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<InsertContact> }) => {
      return apiRequest("PATCH", `/api/contacts/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/contacts"] });
      toast({ title: "Contact updated successfully" });
      resetForm();
    },
    onError: (error: Error) => {
      toast({ title: "Error updating contact", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/contacts/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/contacts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      toast({ title: "Contact deleted" });
      setPendingDelete(null);
    },
    onError: (error: Error) => {
      toast({ title: "Error deleting contact", description: error.message, variant: "destructive" });
    },
  });

  const resetForm = () => {
    setFormData({
      firstName: "",
      lastName: "",
      title: "",
      organization: "",
      email: "",
      phone: "",
      party: "",
      state: "",
      chamber: "",
      notes: "",
      priority: 0,
    });
    setEditingContact(null);
    setIsDialogOpen(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingContact) {
      updateMutation.mutate({ id: editingContact.id, data: formData });
    } else {
      createMutation.mutate(formData as InsertContact);
    }
  };

  const handleEdit = (contact: Contact) => {
    setEditingContact(contact);
    setFormData({
      firstName: contact.firstName,
      lastName: contact.lastName,
      title: contact.title || "",
      organization: contact.organization || "",
      email: contact.email || "",
      phone: contact.phone || "",
      party: contact.party || "",
      state: contact.state || "",
      chamber: contact.chamber || "",
      notes: contact.notes || "",
      priority: contact.priority || 0,
      listId: contact.listId || null,
    });
    setIsDialogOpen(true);
  };

  const lists = contactLists ?? [];
  // A list that was deleted elsewhere falls back to All.
  const activeList =
    filterList === "all" || filterList === "unlisted" || lists.some((l) => l.id === filterList) ? filterList : "all";
  const q = searchQuery.trim().toLowerCase();
  const filtered = !q && filterChamber === "all";
  const inList = (contact: Contact) =>
    activeList === "all" || (activeList === "unlisted" ? !contact.listId : contact.listId === activeList);
  const filteredContacts = (contacts ?? [])
    .filter((contact) => {
      const matchesSearch =
        !q ||
        fullName(contact).toLowerCase().includes(q) ||
        !!contact.organization?.toLowerCase().includes(q) ||
        !!contact.title?.toLowerCase().includes(q) ||
        !!contact.notes?.toLowerCase().includes(q);
      const matchesChamber = filterChamber === "all" || contact.chamber === filterChamber;
      return matchesSearch && matchesChamber && inList(contact);
    })
    .sort((a, b) => {
      if (sortBy === "recent") return String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""));
      if (sortBy === "priority") {
        const d = (b.priority ?? 0) - (a.priority ?? 0);
        if (d !== 0) return d;
      }
      return a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName);
    });
  const clearFilters = () => {
    setSearchQuery("");
    setFilterChamber("all");
  };

  const total = contacts?.length ?? 0;
  const priorityCount = contacts?.filter((c) => (c.priority ?? 0) >= 4).length ?? 0;
  const officeCount = new Set((contacts ?? []).map((c) => c.organization?.trim().toLowerCase()).filter(Boolean)).size;
  const reachable = contacts?.filter((c) => c.email || c.phone).length ?? 0;
  const headerStats =
    contacts && total > 0
      ? ([
          { label: `${total.toLocaleString()} contact${total === 1 ? "" : "s"}`, tone: "primary", testId: "stat-contacts" },
          priorityCount > 0 ? { label: `${priorityCount} high priority`, testId: "stat-priority" } : null,
          officeCount > 0 ? { label: `${officeCount} organization${officeCount === 1 ? "" : "s"}`, testId: "stat-orgs" } : null,
          lists.length > 0 ? { label: `${lists.length} list${lists.length === 1 ? "" : "s"}`, testId: "stat-lists" } : null,
          reachable > 0 && reachable < total ? { label: `${reachable} with email or phone`, testId: "stat-reachable" } : null,
        ] as (HeaderStat | null)[]).filter((x): x is HeaderStat => x !== null)
      : undefined;
  const unlistedCount = contacts?.filter((c) => !c.listId).length ?? 0;
  const listTitle =
    activeList === "all" ? "Your contacts" : activeList === "unlisted" ? "Not in a list" : lists.find((l) => l.id === activeList)?.name ?? "Your contacts";

  return (
    <PageShell className="space-y-6">
      <PageHeader
        variant="band" icon="path"
        eyebrow="Reach"
        title={<span data-testid="text-contacts-title">Contacts</span>}
        description="Keep the people you reach on the Hill organized by list, chamber, and priority."
        className="mb-0"
        stats={headerStats}
        actions={
        <>
        <Button
          variant="outline"
          onClick={() => setShowNewListDialog(true)}
          data-testid="button-new-list-standalone"
        >
          <FolderOpen className="mr-2 h-4 w-4" /> New list
        </Button>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={() => resetForm()} data-testid="button-add-contact">
              <Plus className="w-4 h-4 mr-2" />
              Add Contact
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editingContact ? "Edit Contact" : "Add New Contact"}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="firstName">First Name</Label>
                  <Input
                    id="firstName"
                    value={formData.firstName}
                    onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                    placeholder="John"
                    required
                    data-testid="input-first-name"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="lastName">Last Name</Label>
                  <Input
                    id="lastName"
                    value={formData.lastName}
                    onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                    placeholder="Smith"
                    required
                    data-testid="input-last-name"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="title">Title</Label>
                  <Input
                    id="title"
                    value={formData.title || ""}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder="Chief of Staff"
                    data-testid="input-title"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="organization">Organization</Label>
                  <Input
                    id="organization"
                    value={formData.organization || ""}
                    onChange={(e) => setFormData({ ...formData, organization: e.target.value })}
                    placeholder="Office of Senator..."
                    data-testid="input-organization"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    value={formData.email || ""}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="john@example.gov"
                    data-testid="input-email"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone</Label>
                  <Input
                    id="phone"
                    value={formData.phone || ""}
                    onChange={(e) => setFormData({ ...formData, phone: formatUsPhone(e.target.value) })}
                    placeholder="(202) 555-0100"
                    data-testid="input-phone"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="chamber">Chamber/Type</Label>
                  <Select
                    value={formData.chamber || ""}
                    onValueChange={(value) => setFormData({ ...formData, chamber: value })}
                  >
                    <SelectTrigger data-testid="select-chamber">
                      <SelectValue placeholder="Select..." />
                    </SelectTrigger>
                    <SelectContent>
                      {CHAMBERS.map((c) => (
                        <SelectItem key={c} value={c}>{c}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="party">Party</Label>
                  <Select
                    value={formData.party || ""}
                    onValueChange={(value) => setFormData({ ...formData, party: value })}
                  >
                    <SelectTrigger data-testid="select-party">
                      <SelectValue placeholder="Select..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="D">Democrat</SelectItem>
                      <SelectItem value="R">Republican</SelectItem>
                      <SelectItem value="I">Independent</SelectItem>
                      <SelectItem value="N/A">N/A</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="priority">Priority (0-5)</Label>
                  <Select
                    value={String(formData.priority || 0)}
                    onValueChange={(value) => setFormData({ ...formData, priority: parseInt(value) })}
                  >
                    <SelectTrigger data-testid="select-priority">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[0, 1, 2, 3, 4, 5].map((p) => (
                        <SelectItem key={p} value={String(p)}>{p}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="list">List</Label>
                {creatingList ? (
                  <div className="flex gap-2">
                    <Input
                      autoFocus
                      placeholder="New list name (e.g., VA priority targets)"
                      value={newListName}
                      onChange={(e) => setNewListName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          if (newListName.trim()) createListMutation.mutate(newListName.trim());
                        }
                      }}
                      data-testid="input-new-list-name"
                    />
                    <Button
                      type="button"
                      onClick={() => newListName.trim() && createListMutation.mutate(newListName.trim())}
                      disabled={!newListName.trim() || createListMutation.isPending}
                      data-testid="button-create-list"
                    >
                      Create
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => { setCreatingList(false); setNewListName(""); }}>
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <Select
                    value={formData.listId || "none"}
                    onValueChange={(value) => {
                      if (value === "__create__") {
                        setCreatingList(true);
                      } else {
                        setFormData({ ...formData, listId: value === "none" ? null : value });
                      }
                    }}
                  >
                    <SelectTrigger data-testid="select-list">
                      <SelectValue placeholder="No list" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No list</SelectItem>
                      {contactLists?.map((l) => (
                        <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>
                      ))}
                      <SelectItem value="__create__">+ Create new list…</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="notes">Notes</Label>
                <Textarea
                  id="notes"
                  value={formData.notes || ""}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="Additional notes about this contact..."
                  rows={3}
                  data-testid="input-notes"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={resetForm}>
                  Cancel
                </Button>
                <Button 
                  type="submit" 
                  disabled={createMutation.isPending || updateMutation.isPending}
                  data-testid="button-submit-contact"
                >
                  {createMutation.isPending || updateMutation.isPending ? "Saving..." : editingContact ? "Update" : "Create"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
        </>
        }
      >
        {lists.length > 0 && (
          <div className="inline-flex max-w-full flex-wrap gap-1 rounded-lg bg-white/10 p-1" role="group" aria-label="Show contacts from list">
            {[
              { id: "all", name: "All", n: total },
              ...lists.map((l) => ({ id: l.id, name: l.name, n: contacts?.filter((c) => c.listId === l.id).length ?? 0 })),
              { id: "unlisted", name: "Not in a list", n: unlistedCount },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                className={BAND_FILTER}
                aria-pressed={activeList === f.id}
                onClick={() => setFilterList(f.id)}
                data-testid={`tab-list-${f.id}`}
              >
                {f.name}
                {contacts && <span className="ml-1.5 tabular-nums opacity-70">{f.n}</span>}
              </button>
            ))}
          </div>
        )}
      </PageHeader>

      <Dialog open={showNewListDialog} onOpenChange={(open) => { setShowNewListDialog(open); if (!open) setNewListName(""); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Create a contact list</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Input
              autoFocus
              placeholder="e.g., VA priority targets"
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && newListName.trim()) createListMutation.mutate(newListName.trim());
              }}
              data-testid="input-standalone-list-name"
            />
            <Button
              className="w-full"
              onClick={() => newListName.trim() && createListMutation.mutate(newListName.trim())}
              disabled={!newListName.trim() || createListMutation.isPending}
              data-testid="button-standalone-create-list"
            >
              {createListMutation.isPending ? "Creating…" : "Create List"}
            </Button>
            <p className="text-xs text-muted-foreground">
              Then use a contact's ⋯ menu to add them, or set the list when creating a contact.
            </p>
          </div>
        </DialogContent>
      </Dialog>

      {contactsError && !contacts ? (
        <div className="flex flex-col items-center rounded-xl border bg-card px-6 py-10 text-center shadow-sm" role="alert">
          <p className="text-base font-semibold text-foreground">We couldn't load your contacts</p>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">This is usually a brief hiccup on our side. Try again in a moment.</p>
          <Button variant="outline" className="mt-4" onClick={() => refetchContacts()}>
            Try again
          </Button>
        </div>
      ) : !contacts ? (
        <ContactGridSkeleton />
      ) : total === 0 ? (
        <EmptyState
          icon="path"
          title="Add the people you already know"
          description="Your Hill contacts power warm paths in Strategy: when someone you know once worked alongside a staffer you need to reach, we show you the path."
          action={
            <>
              <Button onClick={() => { resetForm(); setIsDialogOpen(true); }} data-testid="button-add-contact-empty">
                <Plus className="mr-2 h-4 w-4" />
                Add a contact
              </Button>
              <Button variant="outline" onClick={() => setLocation("/staffers")}>
                <Users className="mr-2 h-4 w-4" />
                Find them in the Staff Directory
              </Button>
            </>
          }
        />
      ) : (
        <section className="space-y-4" aria-label="Contacts">
          {contactsError && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200" role="alert">
              <span>We couldn't refresh your contacts, so this may be out of date.</span>
              <Button size="sm" variant="outline" onClick={() => refetchContacts()}>Try again</Button>
            </div>
          )}
          {listsError && !contactLists && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200" role="alert">
              <span>We couldn't load your contact lists.</span>
              <Button size="sm" variant="outline" onClick={() => refetchLists()}>Try again</Button>
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 rounded-xl border bg-card p-3 shadow-sm sm:grid-cols-[minmax(0,1fr)_180px_180px_auto]">
            <div className="relative min-w-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search name, title, organization or notes…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9"
                aria-label="Search contacts"
                data-testid="input-search-contacts"
              />
            </div>
            <Select value={filterChamber} onValueChange={setFilterChamber}>
              <SelectTrigger data-testid="filter-chamber" aria-label="Chamber or type">
                <SelectValue placeholder="Chamber" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All chambers</SelectItem>
                {CHAMBERS.map((c) => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortKey)}>
              <SelectTrigger data-testid="select-sort" aria-label="Sort contacts">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="priority">Priority first</SelectItem>
                <SelectItem value="name">Name A–Z</SelectItem>
                <SelectItem value="recent">Recently added</SelectItem>
              </SelectContent>
            </Select>
            {!filtered && (
              <Button variant="ghost" onClick={clearFilters} data-testid="button-clear-filters">
                Clear
              </Button>
            )}
          </div>

          {filteredContacts.length === 0 ? (
            <div className="rounded-xl border bg-card px-6 py-10 text-center shadow-sm" data-testid="contacts-no-match">
              <p className="text-base font-semibold text-foreground">
                {!filtered ? "No contacts match" : activeList === "unlisted" ? "Everyone is in a list" : "Nobody in this list yet"}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {!filtered
                  ? "Try a shorter name, or widen the chamber."
                  : activeList === "unlisted"
                    ? "Every contact belongs to one of your lists."
                    : "Use a contact's ⋯ menu to add them here, or set the list when you add someone."}
              </p>
              {!filtered && (
                <Button variant="outline" className="mt-4" onClick={clearFilters}>
                  Clear filters
                </Button>
              )}
            </div>
          ) : (
            <>
              <SectionHeader
                className="mb-0"
                title={listTitle}
                count={filteredContacts.length}
                description={
                  sortBy === "priority"
                    ? "Highest priority first. Starred contacts are priority 4 or 5."
                    : sortBy === "recent"
                      ? "Newest first."
                      : "By last name."
                }
              />
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {filteredContacts.map((contact) => (
                  <ContactCard
                    key={contact.id}
                    contact={contact}
                    lists={lists}
                    onEdit={() => handleEdit(contact)}
                    onOrg={() => setOrgName(contact.organization)}
                    onDelete={() => setPendingDelete(contact)}
                    onMove={(listId) => updateMutation.mutate({ id: contact.id, data: { listId } })}
                  />
                ))}
              </div>
            </>
          )}
        </section>
      )}

      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => { if (!open) setPendingDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {pendingDelete ? fullName(pendingDelete) : "this contact"}?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes them and your notes on them for everyone at your firm. It can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (pendingDelete) deleteMutation.mutate(pendingDelete.id);
              }}
              data-testid="button-confirm-delete-contact"
            >
              {deleteMutation.isPending ? "Deleting…" : "Delete contact"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <OrgProfileSheet name={orgName} open={!!orgName} onOpenChange={(o) => !o && setOrgName(null)} />
    </PageShell>
  );
}
