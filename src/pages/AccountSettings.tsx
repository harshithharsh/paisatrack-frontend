import { Download, FileText, LifeBuoy, Trash2 } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth, useDeleteAccount } from '@/hooks/useAuth';

/** Your account and data: download everything, read the privacy policy, get help, or delete the account. */
export function AccountSettings() {
  const auth = useAuth();
  const del = useDeleteAccount();
  const remove = () => {
    const typed = window.prompt(
      'This permanently deletes your account and everything in it: budget, transactions, goals, investments and settings. It can’t be undone.\n\nType DELETE to confirm.',
    );
    if (typed?.trim().toUpperCase() === 'DELETE') del.mutate();
  };
  return (
    <Card>
      <CardHeader className="border-b border-border py-3"><CardTitle>Your account & data</CardTitle></CardHeader>
      <CardContent className="space-y-4 pt-4 text-sm">
        <p className="text-muted">
          Signed in as <span className="font-medium text-ink">{auth.data?.name}</span>
          {auth.data?.email ? <> · {auth.data.email}</> : null}
        </p>
        <div className="flex flex-wrap gap-2">
          <a className={buttonVariants({ variant: "outline", size: "sm" })} href="/api/account/export" download><Download /> Download my data</a>
          <a className={buttonVariants({ variant: "outline", size: "sm" })} href="/api/legal/privacy" target="_blank" rel="noreferrer"><FileText /> Privacy policy</a>
          <a className={buttonVariants({ variant: "outline", size: "sm" })} href="/api/legal/support" target="_blank" rel="noreferrer"><LifeBuoy /> Help & support</a>
        </div>
        <p className="text-xs text-muted">The download is a JSON file with your budget, transactions, accounts, goals, investments and settings. API keys are never included.</p>
        {auth.data?.isOwner ? (
          <p className="text-xs text-muted">This is the owner account, linked to INDmoney. It can’t be deleted from the app.</p>
        ) : (
          <div className="space-y-2 border-t border-border pt-4">
            <Button variant="destructive" size="sm" onClick={remove} disabled={del.isPending}><Trash2 /> {del.isPending ? 'Deleting…' : 'Delete account'}</Button>
            {del.error && <p className="text-xs text-loss-ink" role="alert">{del.error.message}</p>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
