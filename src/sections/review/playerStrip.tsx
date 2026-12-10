import { COLORS } from "@/sections/appShell/theme";
import { Avatar, Box, Typography } from "@mui/material";

interface Props {
  name: string;
  rating?: number;
  color: "w" | "b";
  avatar?: string;
  isUser?: boolean;
  right?: React.ReactNode;
}

export default function PlayerStrip({
  name,
  rating,
  color,
  avatar,
  isUser,
  right,
}: Props) {
  return (
    <Box display="flex" alignItems="center" gap={1} py={0.75} minWidth={0}>
      <Avatar
        src={avatar}
        variant="rounded"
        sx={{
          width: 30,
          height: 30,
          borderRadius: 1,
          fontSize: 14,
          bgcolor: color === "w" ? "#e8e6e3" : "#1d1c1a",
          color: color === "w" ? "#262421" : "#e8e6e3",
          border: `1px solid ${COLORS.border}`,
        }}
      >
        {name[0]?.toUpperCase()}
      </Avatar>
      <Typography noWrap fontWeight={isUser ? 800 : 600} fontSize={15}>
        {name}
      </Typography>
      {rating !== undefined && (
        <Typography color="text.secondary" fontSize={14} flexShrink={0}>
          ({rating})
        </Typography>
      )}
      <Box flex={1} />
      {right}
    </Box>
  );
}
