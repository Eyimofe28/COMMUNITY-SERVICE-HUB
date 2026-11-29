// =============================================================================
// OpportunityTypeIcon - the one icon for each opportunity type, used on every
// page (replaces the per-page guessing from the title)
//
//   <OpportunityTypeIcon type={opp.Type} />
//
// Unknown or missing types show the "Other" icon. Labels: utils/opportunityTypes.js
// =============================================================================

import SchoolRoundedIcon from "@mui/icons-material/SchoolRounded";
import ParkRoundedIcon from "@mui/icons-material/ParkRounded";
import ApartmentRoundedIcon from "@mui/icons-material/ApartmentRounded";
import FoodBankRoundedIcon from "@mui/icons-material/FoodBankRounded";
import HealthAndSafetyRoundedIcon from "@mui/icons-material/HealthAndSafetyRounded";
import VolunteerActivismRoundedIcon from "@mui/icons-material/VolunteerActivismRounded";
import WorkOutlineRoundedIcon from "@mui/icons-material/WorkOutlineRounded";
import StarRoundedIcon from "@mui/icons-material/StarRounded";

import { typeLabel } from "../utils/opportunityTypes";

const ICONS = {
  tutoring: SchoolRoundedIcon,
  environment: ParkRoundedIcon,
  campus: ApartmentRoundedIcon,
  food: FoodBankRoundedIcon,
  health: HealthAndSafetyRoundedIcon,
  outreach: VolunteerActivismRoundedIcon,
  events: WorkOutlineRoundedIcon,
  other: StarRoundedIcon,
};

export default function OpportunityTypeIcon({ type, color = "#0B3D2E", ...props }) {
  const Icon = ICONS[type] || ICONS.other;
  return <Icon sx={{ color }} titleAccess={typeLabel(type)} {...props} />;
}
