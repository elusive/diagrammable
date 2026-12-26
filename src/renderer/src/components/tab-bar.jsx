import { useContext, useRef } from 'react';
import { useHistory } from 'react-router-dom';
import { GlobalContext } from '../context/GlobalContext';

/** The open diagrams. The main process owns the list; clicking only asks it to switch or close. */
const TabBar = () => {
    const { document: doc } = useContext(GlobalContext);
    const documents = window.api?.document;
    const labels = useRef({});
    const history = useHistory();
    if (!documents || !doc.tabs) return null;

    // The bar also shows on the guide and the diagram picker; choosing a tab shows its diagram.
    const showEditor = (result) => {
        if (result?.ok && history.location.pathname !== '/edit') history.push('/edit');
    };
    const switchTo = (id) => documents.switchTab(id).then(showEditor);

    const onKeyDown = (e, index) => {
        const move = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (!move) return;
        e.preventDefault();
        const next = doc.tabs[(index + move + doc.tabs.length) % doc.tabs.length];
        switchTo(next.id);
        // keep the keyboard on the tab just chosen, so repeated arrows keep moving
        labels.current[next.id]?.focus();
    };

    return (
        <div className="doc-tabs">
            <div role="tablist" aria-label="Open diagrams" className="doc-tablist">
                {doc.tabs.map((tab, index) => {
                    const selected = tab.id === doc.activeId;
                    return (
                        <div
                            key={tab.id}
                            className={`doc-tab ${selected ? 'selected' : ''}`}
                            onAuxClick={(e) => e.button === 1 && documents.closeTab(tab.id)}
                        >
                            <button
                                type="button"
                                role="tab"
                                ref={(el) => (labels.current[tab.id] = el)}
                                aria-selected={selected}
                                tabIndex={selected ? 0 : -1}
                                title={tab.path ?? tab.name}
                                className="doc-tab-label"
                                onClick={() => switchTo(tab.id)}
                                onKeyDown={(e) => onKeyDown(e, index)}
                            >
                                {tab.dirty ? '\u2022 ' : ''}
                                {tab.name}
                            </button>
                            <button
                                type="button"
                                className="doc-tab-close"
                                aria-label={`Close ${tab.name}`}
                                onClick={() => documents.closeTab(tab.id)}
                            >
                                {'\u00d7'}
                            </button>
                        </div>
                    );
                })}
            </div>
            <button
                type="button"
                className="doc-tab-new"
                aria-label="New tab"
                title="New tab (Ctrl+N)"
                onClick={() => documents.new().then(showEditor)}
            >
                +
            </button>
        </div>
    );
};

export default TabBar;
