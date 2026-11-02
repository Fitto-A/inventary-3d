import { Hammer } from 'lucide-react';
import { Card, EmptyState, PageHeader } from '../components/ui';

export function PlaceholderPage({ title, description }: { title: string; description: string }) {
  return (
    <>
      <PageHeader title={title} />
      <Card>
        <EmptyState icon={<Hammer className="size-6" />} title="En construcción">
          {description}
        </EmptyState>
      </Card>
    </>
  );
}
