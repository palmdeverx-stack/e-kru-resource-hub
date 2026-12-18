import type { Metadata } from 'next';

import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';

import { getServerTranslations } from 'src/locales/server';

import { RiArrowRightSLine } from 'src/components/remix-icon';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getServerTranslations('marketplace');
  return {
    title: t('legalPage.title') + ' | E-KRU Marketplace',
    description: t('legalPage.description'),
  };
}

const documents = [
  ['footer.links.terms', paths.legal.termsOfService],
  ['footer.links.sellerAgreement', paths.legal.sellerAgreement],
  ['footer.links.privacy', paths.legal.privacyPolicy],
  ['footer.links.copyright', paths.legal.copyrightTakedown],
  ['footer.links.refund', paths.legal.refundPolicy],
  ['footer.links.cookie', paths.legal.cookiePolicy],
  ['legalPage.digitalProductLicense', paths.legal.digitalProductLicense],
  ['legalPage.paymentPayoutPolicy', paths.legal.paymentPayoutPolicy],
  ['legalPage.productContentPolicy', paths.legal.productContentPolicy],
  ['legalPage.complaintDisputePolicy', paths.legal.complaintDisputePolicy],
  ['legalPage.childDataPolicy', paths.legal.childDataPolicy],
  ['legalPage.dataProcessingAgreement', paths.legal.dataProcessingAgreement],
  ['legalPage.subscriptionPolicy', paths.legal.subscriptionPolicy],
  ['legalPage.productSubmissionTerms', paths.legal.productSubmissionTerms],
] as const;

export default async function Page() {
  const { t } = await getServerTranslations('marketplace');
  return (
    <Container maxWidth="lg" sx={{ py: { xs: 4, md: 7 } }}>
      <Typography component="h1" variant="h3">
        {t('legalPage.title')}
      </Typography>
      <Typography color="text.secondary" sx={{ mt: 1, mb: 3 }}>
        {t('legalPage.description')}
      </Typography>
      <Stack spacing={1.5}>
        {documents.map(([labelKey, href]) => (
          <RouterLink key={href} href={href} style={{ color: 'inherit', textDecoration: 'none' }}>
            <Card
              sx={{
                p: 2.25,
                gap: 2,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                '& > svg': { flexShrink: 0, color: 'text.secondary' },
                '&:hover > svg, a:focus-visible & > svg': { color: 'primary.main' },
                transition: 'border-color 160ms ease, box-shadow 160ms ease',
                '&:hover': {
                  borderColor: 'primary.main',
                  boxShadow: 8,
                },
              }}
            >
              <Typography variant="subtitle1">{t(labelKey)}</Typography>
              <RiArrowRightSLine size={22} aria-hidden="true" />
            </Card>
          </RouterLink>
        ))}
      </Stack>
    </Container>
  );
}
