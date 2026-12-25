import { useContext, useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import { GlobalContext } from '../context/GlobalContext';
import Constants from '../constants';
import { findDiagram } from '../context/diagrams';
import { renderDiagram } from '../services/mermaid';

const PreviewStatic = (props) => {
    const { type } = props;
    const { config } = useContext(GlobalContext);
    const containerRef = useRef(null);

    const diagram = findDiagram(type);

    useEffect(() => {
        if (!diagram) return;
        let cancelled = false;
        renderDiagram(`static-${type}`, diagram.code.join('\n'), config)
            .then((fragment) => {
                if (!cancelled && containerRef.current)
                    containerRef.current.replaceChildren(fragment);
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [diagram, type, config]);

    return <div id={Constants.SvgContainerId} ref={containerRef}></div>;
};

PreviewStatic.propTypes = {
    type: PropTypes.string,
};

export default PreviewStatic;
