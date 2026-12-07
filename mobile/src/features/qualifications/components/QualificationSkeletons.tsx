import { SkeletonChip, SkeletonGroup, SkeletonListGroup, SkeletonRow, SkeletonText } from '@/components';
import { useTheme } from '@/theme';

const ROW_WIDTHS: `${number}%`[] = ['60%', '45%', '70%', '50%'];

/** Qualifications: one group of rows, each the type, its status chip and the expiry line. */
export function QualificationsSkeleton() {
  const theme = useTheme();
  return (
    <SkeletonGroup testID="qualifications-loading">
      <SkeletonListGroup>
        {ROW_WIDTHS.map((width, index) => (
          <SkeletonRow key={index} gap={theme.space[6]} chevron>
            <SkeletonText variant="bodyStrong" width={width} />
            <SkeletonChip width={88} />
            <SkeletonText variant="labelCaption" width="40%" />
          </SkeletonRow>
        ))}
      </SkeletonListGroup>
    </SkeletonGroup>
  );
}
