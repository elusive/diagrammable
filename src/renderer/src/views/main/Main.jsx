import { Redirect, Route, Switch } from 'react-router-dom';
import * as views from '../index';
import { Header } from '../../components/index';
import TabBar from '../../components/tab-bar';
import RecoveryPrompt from '../../components/recovery-prompt';
import { GlobalContextProvider } from '../../context/GlobalContext';
import { createTheme, ThemeProvider } from '@mui/material/styles';

const theme = createTheme({
    palette: {
        type: 'light',
        primary: {
            main: '#9e9e9e',
        },
        secondary: {
            main: '#42A5F5',
        },
    },
});

function App() {
    return (
        <GlobalContextProvider>
            <ThemeProvider theme={theme}>
                <Header />
                <TabBar />
                <RecoveryPrompt />
                <Switch>
                    <Route path="/select" component={views.Select} />
                    <Route path="/edit" component={views.Edit} />
                    <Route path="/guide" component={views.Guide} />
                    <Route exact path="/">
                        <Redirect to="/select" />
                    </Route>
                    <Redirect from="*" to="/" />
                </Switch>
            </ThemeProvider>
        </GlobalContextProvider>
    );
}

export default App;
