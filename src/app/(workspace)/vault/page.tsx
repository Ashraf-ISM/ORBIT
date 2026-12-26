import { redirect } from 'next/navigation';

export default function VaultIndexPage() {
  redirect('/vault/notes');
}
