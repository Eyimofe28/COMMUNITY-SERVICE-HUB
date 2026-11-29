// =============================================================================
// SearchField (L1) - the search box shown in the header of list pages
// -----------------------------------------------------------------------------
// A controlled text field: the page keeps the text in state and filters its own
// list with matchesSearch() from utils/search.js. Typing filters immediately;
// the X button clears the search.
//
//   const [search, setSearch] = useState("");
//   <SearchField value={search} onChange={setSearch} placeholder="Search opportunities" />
// =============================================================================

import { TextField, InputAdornment, IconButton } from "@mui/material";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";

export default function SearchField({ value, onChange, placeholder = "Search", width = 260 }) {
  return (
    <TextField
      size="small"
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      sx={{ width, "& .MuiOutlinedInput-root": { borderRadius: "14px", bgcolor: "#F3F4F6" } }}
      slotProps={{
        htmlInput: { "aria-label": placeholder },
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <SearchRoundedIcon fontSize="small" />
            </InputAdornment>
          ),
          endAdornment: value ? (
            <InputAdornment position="end">
              <IconButton size="small" aria-label="Clear search" onClick={() => onChange("")}>
                <CloseRoundedIcon fontSize="small" />
              </IconButton>
            </InputAdornment>
          ) : null,
        },
      }}
    />
  );
}
