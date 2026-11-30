import { createTheme, responsiveFontSizes } from "@mui/material/styles";

// responsiveFontSizes: headings (h1-h6) shrink on smaller screens; unchanged
// at 1200px and wider
const theme = responsiveFontSizes(createTheme({
  palette: {
    primary: {
      main: "#0B3D2E",   // deep MVSU green
    },
    secondary: {
      main: "#1D6F5F",   // lighter green
    },
    background: {
      default: "#F0F4F3",
    }
  },
  typography: {
    fontFamily: "'Inter', sans-serif",
  },
  shape: {
    borderRadius: 16,
  }
}));

export default theme;
