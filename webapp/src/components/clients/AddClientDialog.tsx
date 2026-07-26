import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCreateClient, useUsers } from "@/hooks/useClients";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { Plus } from "lucide-react";
import { LocationCombobox } from "@/components/ui/location-combobox";

export function AddClientDialog({ trigger }: { trigger?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [currentRole, setCurrentRole] = useState("");
  const [currentCompany, setCurrentCompany] = useState("");
  const [yearsExperience, setYearsExperience] = useState("");
  const [location, setLocation] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [assignedCsmId, setAssignedCsmId] = useState<string>("");
  const create = useCreateClient();
  const { data: users } = useUsers();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const client = await create.mutateAsync({
        fullName,
        email,
        phone: phone || undefined,
        currentRole: currentRole || undefined,
        currentCompany: currentCompany || undefined,
        yearsExperience: yearsExperience ? Number(yearsExperience) : undefined,
        location: location || undefined,
        linkedinUrl: linkedinUrl || undefined,
        assignedCsmId: assignedCsmId || undefined,
      });
      toast.success("Client added");
      setOpen(false);
      navigate(`/clients/${client.id}`);
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button>
            <Plus className="h-4 w-4 mr-1" />
            Add client
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">New client onboarding</DialogTitle>
          <DialogDescription>
            Capture the basics. CV upload + job preferences come next.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Full name" required>
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </Field>
            <Field label="Email" required>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </Field>
            <Field label="Phone / WhatsApp">
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
            </Field>
            <Field label="Location">
              <LocationCombobox value={location} onChange={setLocation} />
            </Field>
            <Field label="Current role">
              <Input
                value={currentRole}
                onChange={(e) => setCurrentRole(e.target.value)}
                placeholder="Sr. Product Manager"
              />
            </Field>
            <Field label="Current company">
              <Input
                value={currentCompany}
                onChange={(e) => setCurrentCompany(e.target.value)}
              />
            </Field>
            <Field label="Years exp">
              <Input
                type="number"
                value={yearsExperience}
                onChange={(e) => setYearsExperience(e.target.value)}
              />
            </Field>
            <Field label="LinkedIn URL">
              <Input
                value={linkedinUrl}
                onChange={(e) => setLinkedinUrl(e.target.value)}
                placeholder="linkedin.com/in/…"
              />
            </Field>
          </div>

          <Field label="Assign CSM">
            <Select value={assignedCsmId} onValueChange={setAssignedCsmId}>
              <SelectTrigger>
                <SelectValue placeholder="Choose a success manager…" />
              </SelectTrigger>
              <SelectContent>
                {(users ?? []).map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.name} · {u.clientCount} clients
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? "Adding…" : "Add client"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  children,
  required,
}: {
  label: string;
  children: React.ReactNode;
  required?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs uppercase tracking-wider text-muted-foreground">
        {label} {required ? <span className="text-primary">*</span> : null}
      </Label>
      {children}
    </div>
  );
}
