import Button from './Button.jsx';
import './Pagination.css';

/**
 * Server-side pagination controls.
 *
 * `page`/`pages`/`total`/`limit` come straight from readPagination() in
 * services/pagination.js. Renders nothing when there is a single page.
 */
export default function Pagination({ page, pages, total, limit, label = 'registros', onChange }) {
  if (!pages || pages <= 1) return null;

  const hasRange = limit > 0 && total > 0;
  const from = hasRange ? (page - 1) * limit + 1 : 0;
  const to = hasRange ? Math.min(page * limit, total) : 0;

  return (
    <div className="ui-pagination">
      <div className="ui-pagination__info" aria-live="polite">
        {hasRange ? `Mostrando ${from}–${to} de ${total} ${label}` : `${total} ${label}`}
      </div>
      <div className="ui-pagination__controls">
        <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => onChange(1)}>
          « Primera
        </Button>
        <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          ‹ Anterior
        </Button>
        <span className="ui-pagination__indicator">
          Página {page} de {pages}
        </span>
        <Button size="sm" variant="secondary" disabled={page >= pages} onClick={() => onChange(page + 1)}>
          Siguiente ›
        </Button>
        <Button size="sm" variant="secondary" disabled={page >= pages} onClick={() => onChange(pages)}>
          Última »
        </Button>
      </div>
    </div>
  );
}
