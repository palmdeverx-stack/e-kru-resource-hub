import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';

import { RiFileTextLine } from 'src/components/remix-icon';

export function DocumentCard({
  item,
  badge,
  action,
  metrics,
  preview,
  target,
  rel,
}: {
  item: { title: string; href: string; description?: string | null };
  badge: string;
  action: string;
  metrics?: { created: string; views: string };
  preview?: { src: string; alt: string; uploaded?: boolean };
  target?: string;
  rel?: string;
}) {
  return (
    <Card variant="outlined" sx={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
      {preview ? (
        <Box sx={{ p: 1.5, bgcolor: 'primary.lighter' }}>
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 1 }}>
            <Chip size="small" color="primary" variant="soft" label={badge} />
          </Box>
          <Box sx={{ overflow: 'hidden', borderRadius: 1, bgcolor: 'common.white' }}>
            <Image
              src={preview.src}
              alt={preview.alt}
              width={595}
              height={464}
              sizes="(max-width: 359px) 80vw, 296px"
              unoptimized={preview.uploaded}
              style={{
                display: 'block',
                width: '100%',
                height: 'auto',
                maxHeight: preview.uploaded ? 250 : undefined,
                objectFit: 'contain',
              }}
            />
          </Box>
        </Box>
      ) : (
        <Box sx={{ pt: 1.5, px: 1.5, bgcolor: 'primary.lighter' }}>
          <Box
            sx={{
              p: 1.5,
              minHeight: 164,
              borderRadius: '8px 8px 0 0',
              bgcolor: 'background.paper',
            }}
          >
            <Stack
              direction="row"
              spacing={1}
              alignItems="flex-start"
              justifyContent="space-between"
            >
              <Box
                sx={{
                  color: 'primary.main',
                  width: 42,
                  height: 42,
                  display: 'grid',
                  placeItems: 'center',
                }}
                aria-hidden
              >
                <RiFileTextLine size={30} />
              </Box>
              <Chip size="small" color="primary" variant="soft" label={badge} />
            </Stack>
            <Stack
              aria-hidden
              spacing={0.75}
              alignItems="center"
              sx={{ mt: 3, mb: 1.5, p: 1, border: 1, borderColor: 'divider', borderRadius: 0.75 }}
            >
              <Box sx={{ width: '65%', height: 5, borderRadius: 1, bgcolor: 'primary.lighter' }} />
              <Box sx={{ width: '80%', height: 5, borderRadius: 1, bgcolor: 'primary.lighter' }} />
            </Stack>
            <Box
              aria-hidden
              sx={{ width: '30%', height: 5, borderRadius: 1, bgcolor: 'primary.lighter' }}
            />
          </Box>
        </Box>
      )}
      <Box sx={{ p: 2, flexGrow: 1, overflowWrap: 'anywhere' }}>
        <Link
          href={item.href}
          target={target}
          rel={rel}
          variant="subtitle1"
          color="text.primary"
          underline="hover"
        >
          {item.title}
        </Link>
        {item.description && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {item.description}
          </Typography>
        )}
      </Box>
      {metrics && (
        <Stack direction="row" flexWrap="wrap" gap={1.5} sx={{ px: 2, pb: 1.5 }}>
          <Typography variant="caption" color="text.secondary">
            {metrics.views}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {metrics.created}
          </Typography>
        </Stack>
      )}
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', px: 2, pb: 2 }}>
        <Button
          href={item.href}
          target={target}
          rel={rel}
          variant="outlined"
          size="small"
          aria-label={`${action} ${item.title}`}
        >
          {action}
        </Button>
      </Box>
    </Card>
  );
}
import Image from 'next/image';
