'use client';

import { useRef, useState, useEffect } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import Typography from '@mui/material/Typography';
import TableContainer from '@mui/material/TableContainer';

import { DocumentCard } from './document-card';

type CollectionItem = {
  key: string;
  title: string;
  action?: string;
  opensNewTab?: boolean;
  href: string;
  description?: string | null;
  metrics?: { created: string; views: string };
  preview?: { src: string; alt: string; uploaded: boolean };
};

export function DocumentCollection({
  items,
  table,
  badge,
  action,
  empty,
  opensNewTab = false,
  batchSize,
}: {
  items: CollectionItem[];
  table: boolean;
  badge: string;
  action: string;
  empty: string;
  opensNewTab?: boolean;
  batchSize?: number;
}) {
  const [visibleCount, setVisibleCount] = useState(batchSize ?? items.length);
  const sentinel = useRef<HTMLDivElement>(null);
  const hasMore = batchSize !== undefined && visibleCount < items.length;
  const nextCount = Math.min(visibleCount + (batchSize ?? 0), items.length);
  const visibleItems = batchSize === undefined ? items : items.slice(0, visibleCount);

  useEffect(() => {
    const element = sentinel.current;
    if (!hasMore || !element || !('IntersectionObserver' in window)) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        setVisibleCount((count) => Math.max(count, nextCount));
      },
      { rootMargin: '240px 0px' }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasMore, nextCount]);


  if (!items.length) {
    return (
      <Card variant="outlined" sx={{ p: 4, textAlign: 'center' }}>
        <Typography color="text.secondary">{empty}</Typography>
      </Card>
    );
  }
  const content = table ? (
    <Card variant="outlined">
      <TableContainer>
        <Table size="small" aria-label={badge} sx={{ minWidth: 600, tableLayout: 'fixed' }}>
          <TableHead sx={{ '& .MuiTableCell-head': { height: 52 } }}>
            <TableRow>
              <TableCell sx={{ width: '25%' }}>ชื่อ</TableCell>
              <TableCell>รายละเอียด</TableCell>
              <TableCell align="right" sx={{ width: 144, whiteSpace: 'nowrap' }}>
                การใช้งาน
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {visibleItems.map((item) => (
              <TableRow key={item.key} hover>
                <TableCell
                  component="th"
                  scope="row"
                  sx={{ fontWeight: 600, py: 1.5, overflowWrap: 'anywhere' }}
                >
                  {item.title}
                </TableCell>
                <TableCell sx={{ color: 'text.secondary', py: 1.5, overflowWrap: 'anywhere' }}>
                  <Box
                    sx={{
                      display: '-webkit-box',
                      WebkitBoxOrient: 'vertical',
                      WebkitLineClamp: 2,
                      overflow: 'hidden',
                    }}
                  >
                    {item.description}
                  </Box>
                </TableCell>
                <TableCell align="right">
                  <Button
                    href={item.href}
                    target={(item.opensNewTab ?? opensNewTab) ? '_blank' : undefined}
                    rel={(item.opensNewTab ?? opensNewTab) ? 'noopener noreferrer' : undefined}
                    variant="outlined"
                    color="primary"
                    size="small"
                    aria-label={`${item.action ?? action} ${item.title}`}
                    sx={{ borderRadius: 999, whiteSpace: 'nowrap' }}
                  >
                    {item.action ?? action}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Card>
  ) : (
    <Box
      sx={{
        display: 'grid',
        gap: 2,
        gridTemplateColumns: {
          xs: 'minmax(0, 1fr)',
          sm: 'repeat(2, minmax(0, 1fr))',
          md: 'repeat(3, minmax(0, 1fr))',
          lg: 'repeat(4, minmax(0, 1fr))',
        },
      }}
    >
      {visibleItems.map((item) => (
        <DocumentCard
          key={item.key}
          item={item}
          badge={badge}
          action={item.action ?? action}
          metrics={item.metrics}
          preview={item.preview}
          target={(item.opensNewTab ?? opensNewTab) ? '_blank' : undefined}
          rel={(item.opensNewTab ?? opensNewTab) ? 'noopener noreferrer' : undefined}
        />
      ))}
    </Box>
  );

  return (
    <>
      {content}
      {hasMore && (
        <Box ref={sentinel} sx={{ display: 'flex', justifyContent: 'center', pt: 2 }}>
          <Button onClick={() => setVisibleCount(nextCount)}>แสดงแม่แบบเพิ่มเติม</Button>
        </Box>
      )}
    </>
  );
}
